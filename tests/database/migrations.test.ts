import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

import { WorkspaceRepository } from '@/database/repositories/workspace.repository';

import { createTestDatabase } from './createTestDatabase';

describe('SQLite migrations and initialization', () => {
  it('creates every table, enables foreign keys and defines important indexes', async () => {
    const database = await createTestDatabase();
    const tables = await database.all<{ name: string }>(
      `select name from sqlite_master where type = 'table' order by name`,
    );
    expect(tables.map(({ name }) => name)).toEqual(
      expect.arrayContaining([
        'workspaces',
        'customers',
        'vehicles',
        'debts',
        'payments',
        'payment_reversals',
        'reminders',
        'settings',
        // Retida apenas pelo histórico de migrations; o aplicativo não usa mais a fila.
        'sync_queue',
        'audit_logs',
        'collection_attempts',
      ]),
    );
    expect(
      (await database.get<{ foreign_keys: number }>('PRAGMA foreign_keys'))?.foreign_keys,
    ).toBe(1);
    const indexes = await database.all<{ name: string }>(
      `select name from sqlite_master where type = 'index'`,
    );
    expect(indexes.map(({ name }) => name)).toEqual(
      expect.arrayContaining([
        'payments_workspace_operation_unique',
        'payment_reversals_workspace_payment_unique',
        'debts_workspace_due_date_idx',
        'reminders_workspace_debt_type_scheduled_unique',
        'collection_attempts_workspace_customer_attempted_idx',
      ]),
    );
    expect(
      (await database.get<{ integrity_check: string }>('PRAGMA integrity_check'))?.integrity_check,
    ).toBe('ok');
    expect(await database.all('PRAGMA foreign_key_check')).toHaveLength(0);
    database.close();
  });

  it('initializes the workspace idempotently', async () => {
    const database = await createTestDatabase();
    const repository = new WorkspaceRepository(database);
    const first = await repository.initializeLocal();
    const second = await repository.initializeLocal();
    expect(second.id).toBe(first.id);
    expect(
      (await database.get<{ count: number }>('select count(*) as count from workspaces'))?.count,
    ).toBe(1);
    database.close();
  });

  it('reopens a persisted database and reapplies migrations safely', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'fiados-moreira-'));
    const path = join(directory, 'test.sqlite');
    const first = await createTestDatabase(path);
    const workspace = await new WorkspaceRepository(first).initializeLocal();
    first.close();
    const reopened = await createTestDatabase(path);
    expect((await new WorkspaceRepository(reopened).getLocal())?.id).toBe(workspace.id);
    reopened.close();
    rmSync(directory, { recursive: true, force: true });
  });

  it('updates an existing installation while preserving its workspace and financial data', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'fiados-moreira-upgrade-'));
    const path = join(directory, 'legacy.sqlite');
    const legacy = new DatabaseSync(path);
    legacy.exec('PRAGMA foreign_keys = ON;');
    legacy.exec(`create table __drizzle_migrations (
      id integer primary key autoincrement, hash text not null, created_at numeric
    )`);
    const journal = JSON.parse(
      readFileSync(join(process.cwd(), 'drizzle/meta/_journal.json'), 'utf8'),
    ) as { entries: Array<{ tag: string; when: number }> };
    for (const entry of journal.entries.slice(0, 3)) {
      const sql = readFileSync(join(process.cwd(), 'drizzle', `${entry.tag}.sql`), 'utf8');
      for (const statement of sql.split('--> statement-breakpoint')) {
        if (statement.trim()) legacy.exec(statement);
      }
      legacy
        .prepare('insert into __drizzle_migrations (hash, created_at) values (?, ?)')
        .run('', entry.when);
    }
    legacy.exec(`
      insert into workspaces (id, name, timezone, currency)
        values ('workspace-legacy', 'Oficina legada', 'America/Fortaleza', 'BRL');
      insert into customers (id, workspace_id, name)
        values ('customer-legacy', 'workspace-legacy', 'Cliente legado');
      insert into vehicles (id, workspace_id, customer_id, type, brand, model)
        values ('vehicle-legacy', 'workspace-legacy', 'customer-legacy', 'car', 'Fiat', 'Uno');
      insert into debts
        (id, workspace_id, customer_id, vehicle_id, description, total_cents, service_date)
        values
        ('debt-legacy', 'workspace-legacy', 'customer-legacy', 'vehicle-legacy',
         'Serviço legado', 10000, '2026-11-20');
      insert into payments
        (id, workspace_id, debt_id, operation_id, amount_cents, payment_method, paid_at)
        values
        ('payment-legacy', 'workspace-legacy', 'debt-legacy', 'operation-legacy',
         2500, 'cash', '2026-11-21T12:00:00.000Z');
    `);
    legacy.close();

    const upgraded = await createTestDatabase(path);
    const debtColumns = await upgraded.all<{ name: string }>('PRAGMA table_info(debts)');
    expect(debtColumns.map(({ name }) => name)).not.toContain('vehicle_id');
    const localWorkspace = await new WorkspaceRepository(upgraded).initializeLocal();
    expect(localWorkspace).toMatchObject({ id: 'workspace-legacy', name: 'Oficina legada' });
    expect(await upgraded.get('select count(*) as count from workspaces')).toEqual({ count: 1 });
    expect(
      await upgraded.get('select id from vehicles where id = ?', ['vehicle-legacy']),
    ).not.toBeNull();
    expect(await upgraded.get('select id from debts where id = ?', ['debt-legacy'])).not.toBeNull();
    expect(
      await upgraded.get('select id from payments where id = ?', ['payment-legacy']),
    ).not.toBeNull();
    expect(await upgraded.all('PRAGMA foreign_key_check')).toHaveLength(0);
    upgraded.close();
    rmSync(directory, { recursive: true, force: true });
  });

  it('enforces monetary checks and restrictive foreign keys', async () => {
    const database = await createTestDatabase();
    const workspace = await new WorkspaceRepository(database).initializeLocal();
    await expect(
      database.run(
        `insert into payments (id, workspace_id, debt_id, operation_id, amount_cents, payment_method, paid_at)
         values (?, ?, ?, ?, ?, ?, ?)`,
        [
          '00000000-0000-4000-8000-000000000001',
          workspace.id,
          'missing',
          '00000000-0000-4000-8000-000000000002',
          0,
          'cash',
          new Date().toISOString(),
        ],
      ),
    ).rejects.toThrow();
    database.close();
  });
});
