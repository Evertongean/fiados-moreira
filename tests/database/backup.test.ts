import { createDecipheriv, pbkdf2Sync, randomBytes, randomUUID } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { BackupRepository } from '@/database/repositories/backup.repository';
import { CustomerRepository } from '@/database/repositories/customer.repository';
import { SettingsRepository } from '@/database/repositories/settings.repository';
import { WorkspaceRepository } from '@/database/repositories/workspace.repository';
import type { SqlExecutor } from '@/database/types/executor';
import { BackupCodec, type BackupData } from '@/features/backup/backupFormat';
import {
  BackupService,
  type BackupScratch,
  type BackupStorage,
} from '@/features/backup/BackupService';
import { DebtService } from '@/features/debts/services/DebtService';
import { PaymentReversalService } from '@/features/payments/services/PaymentReversalService';
import { PaymentService } from '@/features/payments/services/PaymentService';

import { createTestDatabase, migrateTestDatabase } from './createTestDatabase';
import { NodeSqlExecutor } from './NodeSqlExecutor';

jest.setTimeout(30_000);

const PASSWORD = 'Oficina fictícia 🔧 2026';
const VERSION = 4;
const codec = new BackupCodec(async (length) => new Uint8Array(randomBytes(length)));

const scratch: BackupScratch = async (version, task) => {
  const sqlite = new DatabaseSync(':memory:');
  try {
    migrateTestDatabase(sqlite, version);
    return await task(NodeSqlExecutor.fromDatabase(sqlite), async () =>
      migrateTestDatabase(sqlite),
    );
  } finally {
    sqlite.close();
  }
};

function storage() {
  const files = new Map<string, Uint8Array>();
  const write: jest.MockedFunction<BackupStorage['write']> = jest.fn(
    async (name, bytes, recovery) => {
      const uri = `${recovery ? 'recovery' : 'export'}/${files.size}/${name}`;
      files.set(uri, bytes.slice());
      return { name, uri };
    },
  );
  return { files, write };
}

function makeService(db: SqlExecutor, files: BackupStorage) {
  return new BackupService(db, VERSION, scratch, codec, files);
}

async function seed(db: SqlExecutor) {
  const { id } = await new WorkspaceRepository(db).initializeLocal();
  const customer = await new CustomerRepository(db).create(id, { name: 'Cliente de Teste' });
  const debt = await new DebtService(db).create(id, {
    customerId: customer.id,
    description: 'Manutenção sintética',
    totalCents: 30_000,
    serviceDate: '2026-01-01',
  });
  const payments = new PaymentService(db);
  const first = await payments.register(id, {
    amountCents: 8000,
    debtId: debt.id,
    paidAt: '2026-01-02T12:00:00.000Z',
    paymentMethod: 'cash',
    operationId: randomUUID(),
  });
  await new PaymentReversalService(db).reverse(id, {
    paymentId: first.id,
    reason: 'Estorno de teste',
    reversedAt: '2026-01-03T12:00:00.000Z',
    operationId: randomUUID(),
  });
  await payments.register(id, {
    amountCents: 5000,
    debtId: debt.id,
    paidAt: '2026-01-04T12:00:00.000Z',
    paymentMethod: 'pix',
    operationId: randomUUID(),
  });
  const canceled = await new DebtService(db).create(id, {
    customerId: customer.id,
    description: 'Serviço cancelado',
    totalCents: 10_000,
    serviceDate: '2026-01-01',
  });
  await new DebtService(db).cancel(id, canceled.id, {
    operationId: randomUUID(),
    reason: 'Cancelado para teste',
  });
  await db.run(
    `insert into vehicles (id,workspace_id,customer_id,type,brand,model) values (?, ?, ?, 'car', 'Teste', 'Modelo')`,
    [randomUUID(), id, customer.id],
  );
  await db.run(
    `insert into collection_attempts (id,workspace_id,customer_id,debt_id,template_type,attempted_at) values (?, ?, ?, ?, 'no_due', '2026-01-05T12:00:00.000Z')`,
    [randomUUID(), id, customer.id, debt.id],
  );
  await db.run(
    `insert into reminders (id,workspace_id,debt_id,type,scheduled_at,status,notification_identifier) values (?, ?, ?, 'custom','2028-01-01T12:00:00.000Z','scheduled','old-device')`,
    [randomUUID(), id, debt.id],
  );
  const settings = new SettingsRepository(db);
  await settings.set(id, 'notification_weekly_schedule', {
    entries: [{ identifier: 'old-weekly' }],
  });
  await settings.set(id, 'payments.pix', { key: 'contato@example.invalid' });
  return id;
}

async function exportSeed() {
  const directory = mkdtempSync(join(tmpdir(), 'fiados-backup-source-'));
  const source = await createTestDatabase(join(directory, 'source.sqlite'));
  try {
    const id = await seed(source);
    const exported = await makeService(source, {
      async write(name, bytes) {
        const uri = join(directory, name);
        writeFileSync(uri, bytes, { flag: 'wx' });
        return { name, uri };
      },
    }).export(id, PASSWORD, 'dark');
    expect(exported.name).toMatch(/\.fmbak$/);
    const bytes = new Uint8Array(readFileSync(exported.uri));
    const data = await codec.open(bytes, PASSWORD);
    return { id, bytes, data };
  } finally {
    source.close();
    rmSync(directory, { recursive: true });
  }
}

async function expectRestoredRecords(target: SqlExecutor, data: BackupData) {
  const actual = await new BackupRepository(target).capture(VERSION);
  const { audit_logs: events, ...records } = actual;
  const { audit_logs: previous, ...expected } = data.tables;
  expect(records).toEqual(expected);
  expect(events?.slice(0, -1)).toEqual(previous);
  const restore = events?.at(-1);
  expect(restore).toMatchObject({
    entity_type: 'backup',
    action: 'restore',
    operation_id: expect.any(String),
  });
  expect(JSON.parse(String(restore?.metadata_json))).toEqual({
    source: 'local_file',
    backupCreatedAt: data.createdAt,
  });
}

describe('encrypted local backup', () => {
  let source: Awaited<ReturnType<typeof exportSeed>>;

  beforeAll(async () => {
    source = await exportSeed();
  });

  it('can be decrypted by an independent AES-GCM and PBKDF2 implementation', () => {
    const header = source.bytes.subarray(0, 33);
    expect(Buffer.from(header.subarray(0, 5))).toEqual(Buffer.from([70, 77, 66, 75, 1]));
    const key = pbkdf2Sync(PASSWORD, header.subarray(5, 21), 600_000, 32, 'sha256');
    const decipher = createDecipheriv('aes-256-gcm', key, header.subarray(21));
    decipher.setAAD(header);
    decipher.setAuthTag(source.bytes.subarray(-16));
    const plaintext = Buffer.concat([
      decipher.update(source.bytes.subarray(33, -16)),
      decipher.final(),
    ]);
    expect(JSON.parse(plaintext.toString('utf-8'))).toEqual(source.data);
  });

  it('blocks export and replacement when a populated table is outside the backup inventory', async () => {
    const target = await createTestDatabase();
    try {
      const { id } = await new WorkspaceRepository(target).initializeLocal();
      await target.exec(
        "create table extra_records (id text); insert into extra_records values ('keep')",
      );
      const files = storage();
      const service = makeService(target, files);
      await expect(service.export(id, PASSWORD, 'light')).rejects.toThrow(/table inventory/);
      const preview = await service.preview(source.bytes, PASSWORD);
      await expect(service.restore(preview, PASSWORD, 'light')).rejects.toThrow(
        /cópia de segurança falhou/,
      );
      expect(files.write).not.toHaveBeenCalled();
      expect((await new WorkspaceRepository(target).getLocal())?.id).toBe(id);
      expect(await target.get('select id from extra_records')).toEqual({ id: 'keep' });
    } finally {
      target.close();
    }
  });

  it('restores a full export in an empty installation with original records and balances', async () => {
    const target = await createTestDatabase();
    try {
      const original = await new WorkspaceRepository(target).initializeLocal();
      const files = storage();
      const service = makeService(target, files);
      const preview = await service.preview(source.bytes, PASSWORD);
      expect(preview).toMatchObject({
        hasLocalData: false,
        summary: { customers: 1, vehicles: 1, debts: 2, payments: 2, totalReceivableCents: 25_000 },
      });
      const result = await service.restore(preview, PASSWORD, 'light');
      expect(result).toMatchObject({ workspace: { id: source.id }, theme: 'dark' });
      const recovered = await codec.open(files.files.get(result.recovery.uri)!, PASSWORD);
      expect(recovered.tables.workspaces?.[0]?.id).toBe(original.id);
      await expectRestoredRecords(target, source.data);
      expect(await new BackupRepository(target).summarize()).toEqual(preview.summary);
      expect(source.data.tables.settings).toEqual([
        expect.objectContaining({ key: 'payments.pix' }),
      ]);
      expect(source.data.tables.reminders?.[0]).toMatchObject({
        notification_identifier: null,
        status: 'pending',
      });
      expect(source.data.tables.payment_reversals).toHaveLength(1);
      expect(source.data.tables.audit_logs?.length).toBeGreaterThan(0);
    } finally {
      target.close();
    }
  });

  it('replaces an occupied database, keeps a recoverable copy and never merges duplicate rows', async () => {
    const target = await createTestDatabase();
    try {
      const id = await seed(target);
      const old = await new BackupRepository(target).capture(VERSION);
      expect(id).not.toBe(source.id);
      const files = storage();
      const service = makeService(target, files);
      const first = await service.preview(source.bytes, PASSWORD);
      expect(first.hasLocalData).toBe(true);
      const pending = service.restore(first, PASSWORD, 'light');
      await expect(service.restore(first, PASSWORD, 'light')).rejects.toThrow(/Valide o arquivo/);
      const result = await pending;
      expect((await codec.open(files.files.get(result.recovery.uri)!, PASSWORD)).tables).toEqual(
        old,
      );
      const second = await service.preview(source.bytes, PASSWORD);
      await service.restore(second, PASSWORD, 'dark');
      await expectRestoredRecords(target, source.data);
    } finally {
      target.close();
    }
  });

  it('rejects wrong passwords, tampering and future container versions', async () => {
    await expect(codec.open(source.bytes, 'uma senha diferente')).rejects.toThrow(
      /Senha incorreta/,
    );
    const corrupt = source.bytes.slice();
    corrupt[corrupt.length - 1] = (corrupt.at(-1) ?? 0) ^ 1;
    await expect(codec.open(corrupt, PASSWORD)).rejects.toThrow(/arquivo corrompido/);
    const future = source.bytes.slice();
    future[4] = 99;
    await expect(codec.open(future, PASSWORD)).rejects.toThrow(/incompatível/);
  });

  it('migrates older schemas and rejects future schemas before touching the local database', async () => {
    const target = await createTestDatabase();
    try {
      await new WorkspaceRepository(target).initializeLocal();
      const legacy = await scratch(1, async (db) => {
        const { id } = await new WorkspaceRepository(db).initializeLocal();
        const customer = await new CustomerRepository(db).create(id, { name: 'Cliente legado' });
        await db.run(
          `insert into vehicles (id,workspace_id,customer_id,type,brand,model) values ('vehicle', ?, ?, 'car','Teste','Modelo')`,
          [id, customer.id],
        );
        await db.run(
          `insert into debts (id,workspace_id,customer_id,vehicle_id,description,total_cents,service_date) values ('debt', ?, ?, 'vehicle','Serviço',123,'2026-01-01')`,
          [id, customer.id],
        );
        return {
          ...source.data,
          schemaVersion: 1,
          tables: await new BackupRepository(db).capture(1),
        };
      });
      const service = makeService(target, storage());
      const preview = await service.preview(await codec.seal(legacy, PASSWORD), PASSWORD);
      expect(preview.summary).toMatchObject({ vehicles: 1, totalReceivableCents: 123 });
      await service.restore(preview, PASSWORD, 'light');
      expect(await target.get('select id from vehicles')).toMatchObject({ id: 'vehicle' });
      await expect(
        service.preview(await codec.seal({ ...legacy, schemaVersion: 99 }, PASSWORD), PASSWORD),
      ).rejects.toThrow(/versão do banco.*incompatível/);
    } finally {
      target.close();
    }
  });

  it.each([
    [
      'fractional amounts',
      (data: BackupData) => {
        data.tables.payments![0]!.amount_cents = 1.5;
      },
    ],
    [
      'overpayment',
      (data: BackupData) => {
        data.tables.payments!.forEach((payment) => {
          payment.amount_cents = 31_000;
        });
      },
    ],
    [
      'orphan reference',
      (data: BackupData) => {
        data.tables.payments![0]!.debt_id = randomUUID();
      },
    ],
    [
      'duplicate rows',
      (data: BackupData) => {
        data.tables.payments!.push(data.tables.payments![0]!);
      },
    ],
  ])('rejects an authenticated file with %s before any local changes', async (_label, mutate) => {
    const target = await createTestDatabase();
    try {
      await new WorkspaceRepository(target).initializeLocal();
      const file = JSON.parse(JSON.stringify(source.data)) as BackupData;
      mutate(file);
      const service = makeService(target, storage());
      const bytes = await codec.seal(file, PASSWORD);
      await expect(service.preview(bytes, PASSWORD)).rejects.toThrow(/inválido|inconsistentes/);
      expect(await target.get('select count(*) as count from workspaces')).toEqual({ count: 1 });
    } finally {
      target.close();
    }
  });

  it('aborts without changes if the recovery copy cannot be written', async () => {
    const target = await createTestDatabase();
    try {
      await seed(target);
      const before = await new BackupRepository(target).capture(VERSION);
      const files = storage();
      files.write.mockRejectedValue(new Error('disk full'));
      const service = makeService(target, files);
      const preview = await service.preview(source.bytes, PASSWORD);
      await expect(service.restore(preview, PASSWORD, 'light')).rejects.toThrow(
        /cópia de segurança falhou/,
      );
      expect(await new BackupRepository(target).capture(VERSION)).toEqual(before);
    } finally {
      target.close();
    }
  });

  it('rolls back every table if writing the audit event fails after replacement', async () => {
    const target = await createTestDatabase();
    try {
      await seed(target);
      const before = await new BackupRepository(target).capture(VERSION);
      await target.exec(
        `create trigger fail_restore before insert on audit_logs when new.entity_type = 'backup'
         begin select raise(abort, 'test failure'); end`,
      );
      const files = storage();
      const service = makeService(target, files);
      const preview = await service.preview(source.bytes, PASSWORD);
      await expect(service.restore(preview, PASSWORD, 'light')).rejects.toThrow('test failure');
      expect(files.write).toHaveBeenCalledWith(
        expect.stringContaining('seguranca'),
        expect.any(Uint8Array),
        true,
      );
      expect(await new BackupRepository(target).capture(VERSION)).toEqual(before);
    } finally {
      target.close();
    }
  });

  it('recovers the old records after closing a WAL database during an uncommitted replacement', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'fiados-backup-interruption-'));
    const path = join(directory, 'interrupted.sqlite');
    try {
      const target = await createTestDatabase(path);
      let before: BackupData['tables'];
      try {
        await seed(target);
        const repository = new BackupRepository(target);
        before = await repository.capture(VERSION);
        await target.exec('BEGIN IMMEDIATE');
        await repository.clear();
        await repository.importRows(source.data);
        expect((await new WorkspaceRepository(target).getLocal())?.id).toBe(source.id);
      } finally {
        target.close();
      }
      const reopened = await createTestDatabase(path);
      try {
        expect(await new BackupRepository(reopened).capture(VERSION)).toEqual(before);
        expect(await reopened.all('pragma foreign_key_check')).toEqual([]);
      } finally {
        reopened.close();
      }
    } finally {
      rmSync(directory, { recursive: true });
    }
  });
});
