import type { SqlExecutor } from '@/database/types/executor';
import {
  BACKUP_DEVICE_RESET_KEY,
  BACKUP_FREQUENCY_KEY,
  BACKUP_LAST_EXPORT_KEY,
  isBackupFrequency,
} from '@/features/backup/backupSettings';
import { COLLECTION_TEMPLATES_KEY } from '@/features/collections/domain/collectionMessages';
import type { BackupData, BackupRow } from '@/features/backup/backupFormat';
import { calculateDebtSummaryFromTotals } from '@/features/debts/domain/finance';

// Parent-first order follows the SQLite foreign keys, including the legacy tables.
const TABLES = [
  'workspaces',
  'customers',
  'vehicles',
  'debts',
  'payments',
  'payment_reversals',
  'audit_logs',
  'reminders',
  'settings',
  'sync_queue',
  'collection_attempts',
] as const;
const DEVICE_SETTINGS = ['notification_weekly_schedule', BACKUP_DEVICE_RESET_KEY];

export interface BackupSummary {
  customers: number;
  vehicles: number;
  debts: number;
  payments: number;
  totalReceivableCents: number;
  hasData: boolean;
}

function tablesForVersion(version: number) {
  // Collection attempts were introduced by migration 0002 (the third migration).
  return version < 3 ? TABLES.filter((name) => name !== 'collection_attempts') : TABLES;
}

function quoteIdentifier(identifier: string): string {
  return `"${identifier.replaceAll('"', '""')}"`;
}

interface Column {
  name: string;
  type: string;
  notnull: number;
  pk: number;
}

function assertCell(column: Column, value: BackupRow[string] | undefined) {
  if (value === null && !column.notnull && !column.pk) return;
  if (column.type.toUpperCase() === 'INTEGER' && Number.isSafeInteger(value)) return;
  if (column.type.toUpperCase() === 'TEXT' && typeof value === 'string') {
    if ((column.pk || column.name.endsWith('_id') || column.name === 'id') && !value.trim()) {
      throw new Error('Empty identifier');
    }
    if (column.name.endsWith('_at')) {
      const iso = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value)
        ? `${value.replace(' ', 'T')}Z`
        : value;
      if (!Number.isFinite(Date.parse(iso))) throw new Error('Invalid timestamp');
    }
    if (column.name === 'service_date' || column.name === 'due_date') {
      const parsed = new Date(`${value}T00:00:00.000Z`);
      if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
        throw new Error('Invalid civil date');
      }
    }
    if (column.name === 'value_json' || column.name === 'metadata_json') JSON.parse(value);
    return;
  }
  throw new Error('Invalid backup cell');
}

function portableRow(table: string, row: BackupRow): BackupRow | null {
  if (table === 'settings' && DEVICE_SETTINGS.some((key) => row.key === key)) return null;
  if (table !== 'reminders') return row;
  return {
    ...row,
    notification_identifier: null,
    status: row.status === 'scheduled' ? 'pending' : (row.status ?? null),
  };
}

function assertSetting(row: BackupRow): void {
  if (typeof row.value_json !== 'string') throw new Error('Missing setting value');
  const value: unknown = JSON.parse(row.value_json);
  if (row.key === BACKUP_FREQUENCY_KEY && !isBackupFrequency(value)) {
    throw new Error('Invalid backup frequency');
  }
  if (
    row.key === BACKUP_LAST_EXPORT_KEY &&
    (typeof value !== 'string' || !Number.isFinite(Date.parse(value)))
  ) {
    throw new Error('Invalid backup timestamp');
  }
  if (
    row.key === COLLECTION_TEMPLATES_KEY &&
    (typeof value !== 'object' ||
      value === null ||
      Array.isArray(value) ||
      Object.values(value).some((entry: unknown) => typeof entry !== 'string' || !entry.trim()))
  ) {
    throw new Error('Invalid collection templates');
  }
}

export class BackupRepository {
  constructor(private readonly executor: SqlExecutor) {}

  async capture(schemaVersion: number): Promise<BackupData['tables']> {
    const expected = tablesForVersion(schemaVersion);
    const inventory = await this.executor.all<{ name: string }>(`
      select name from sqlite_master
      where type = 'table' and name not glob 'sqlite_*' and name != '__drizzle_migrations'`);
    if (
      inventory.length !== expected.length ||
      inventory.some(({ name }) => !expected.some((table) => table === name))
    ) {
      throw new Error('SQLite table inventory differs from the backup schema');
    }
    const tables: BackupData['tables'] = {};
    for (const table of expected) {
      const rows = await this.executor.all<BackupRow>(`select * from ${quoteIdentifier(table)}`);
      tables[table] = rows.flatMap((row) => {
        const portable = portableRow(table, row);
        return portable ? [portable] : [];
      });
    }
    return tables;
  }

  async importRows(data: Pick<BackupData, 'schemaVersion' | 'tables'>): Promise<void> {
    const names = tablesForVersion(data.schemaVersion);
    if (Object.keys(data.tables).length !== names.length) throw new Error('Invalid backup tables');
    for (const table of names) {
      const rows = data.tables[table];
      if (!rows) throw new Error('Missing backup table');
      const columns = await this.executor.all<Column>(
        `pragma table_info(${quoteIdentifier(table)})`,
      );
      if (!columns.length) throw new Error('Backup table is missing in SQLite');
      const fields = columns.map(({ name }) => quoteIdentifier(name));
      const placeholders = columns.map(() => '?');
      const insert = `insert into ${quoteIdentifier(table)} (${fields.join(',')}) values (${placeholders.join(',')})`;
      for (const row of rows) {
        if (Object.keys(row).length !== columns.length) throw new Error('Invalid backup columns');
        for (const column of columns) {
          if (!Object.hasOwn(row, column.name)) throw new Error('Missing backup column');
          assertCell(column, row[column.name]);
        }
        if (table === 'workspaces') {
          if (row.currency !== 'BRL' || typeof row.timezone !== 'string')
            throw new Error('Invalid workspace');
          new Intl.DateTimeFormat('pt-BR', { timeZone: row.timezone });
        }
        if (table === 'settings') assertSetting(row);
        if (
          table === 'debts' &&
          row.canceled_at !== null &&
          (typeof row.cancellation_reason !== 'string' || !row.cancellation_reason.trim())
        ) {
          throw new Error('Missing cancellation reason');
        }
        const portable = portableRow(table, row);
        if (portable)
          await this.executor.run(
            insert,
            columns.map(({ name }) => portable[name] ?? null),
          );
      }
    }
  }

  async clear(): Promise<void> {
    for (const table of [...TABLES].reverse()) {
      await this.executor.run(`delete from ${quoteIdentifier(table)}`);
    }
  }

  async validate(): Promise<void> {
    if ((await this.executor.all('pragma foreign_key_check')).length)
      throw new Error('Invalid foreign key');
    if (!(await this.executor.get('select 1 from workspaces limit 1')))
      throw new Error('Missing workspace');
    await this.totalReceivable();
  }

  private async totalReceivable(): Promise<number> {
    const debts = await this.executor.all<{
      totalCents: number;
      grossCents: number;
      reversedCents: number;
      canceledAt: string | null;
    }>(`
      select d.total_cents as totalCents, d.canceled_at as canceledAt,
        coalesce(sum(p.amount_cents), 0) as grossCents,
        coalesce(sum(case when r.id is not null then p.amount_cents else 0 end), 0) as reversedCents
      from debts d left join payments p on p.workspace_id = d.workspace_id and p.debt_id = d.id
      left join payment_reversals r on r.workspace_id = p.workspace_id and r.payment_id = p.id
      group by d.id`);
    let total = 0;
    for (const debt of debts) {
      const summary = calculateDebtSummaryFromTotals(
        debt.totalCents,
        debt.grossCents,
        debt.reversedCents,
      );
      if (debt.canceledAt && summary.netPaidCents !== 0)
        throw new Error('Canceled debt has payments');
      if (!debt.canceledAt) total += summary.pendingCents;
      if (!Number.isSafeInteger(total)) throw new Error('Invalid total receivable');
    }
    return total;
  }

  async summarize(): Promise<BackupSummary> {
    const counts = await this.executor.get<
      Omit<BackupSummary, 'totalReceivableCents' | 'hasData'> & { other: number }
    >(
      `
      select (select count(*) from customers) as customers, (select count(*) from vehicles) as vehicles,
        (select count(*) from debts) as debts, (select count(*) from payments) as payments,
        ((select count(*) from audit_logs) + (select count(*) from settings where key not in (?, ?))
          + (select count(*) from reminders) + (select count(*) from collection_attempts)
          + (select count(*) from sync_queue)
          + ((select count(*) from workspaces) > 1)) as other`,
      DEVICE_SETTINGS,
    );
    if (!counts) throw new Error('Missing backup summary');
    const { other, ...records } = counts;
    return {
      ...records,
      totalReceivableCents: await this.totalReceivable(),
      hasData: Object.values(records).some(Boolean) || other > 0,
    };
  }
}
