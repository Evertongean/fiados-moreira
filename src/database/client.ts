import { drizzle, type ExpoSQLiteDatabase } from 'drizzle-orm/expo-sqlite';
import { migrate } from 'drizzle-orm/expo-sqlite/migrator';
import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';
import { Platform } from 'react-native';

import migrations from '../../drizzle/migrations';
import { DATABASE_BUSY_TIMEOUT_MS, DATABASE_NAME } from './config';
import { AppDatabaseError } from './errors/DatabaseError';
import { ExpoSqlExecutor } from './executor';
import { WorkspaceRepository } from './repositories/workspace.repository';
import * as schema from './schema';
import type { WorkspaceRow } from './schema';
import type { SqlExecutor } from './types/executor';

export type AppDrizzleDatabase = ExpoSQLiteDatabase<typeof schema>;

export interface DatabaseEnvironment {
  sqlite: SQLiteDatabase;
  drizzle: AppDrizzleDatabase;
  executor: ExpoSqlExecutor;
  workspace: WorkspaceRow;
}

let environmentPromise: Promise<DatabaseEnvironment> | null = null;

export const LOCAL_SCHEMA_VERSION = migrations.journal.entries.length;

export async function withBackupScratch<T>(
  version: number,
  task: (executor: SqlExecutor, upgrade: () => Promise<void>) => Promise<T>,
): Promise<T> {
  const sqlite = await openDatabaseAsync(':memory:', { useNewConnection: true });
  const database = drizzle(sqlite, { schema });
  const apply = async (target: number) => {
    await sqlite.execAsync('PRAGMA foreign_keys = OFF;');
    try {
      await migrate(database, {
        ...migrations,
        journal: { ...migrations.journal, entries: migrations.journal.entries.slice(0, target) },
      });
    } finally {
      await sqlite.execAsync('PRAGMA foreign_keys = ON;');
    }
  };
  try {
    await apply(version);
    return await task(new ExpoSqlExecutor(sqlite), () => apply(LOCAL_SCHEMA_VERSION));
  } finally {
    await sqlite.closeAsync();
  }
}

async function configure(database: SQLiteDatabase): Promise<void> {
  await database.execAsync(`
    PRAGMA foreign_keys = ON;
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = FULL;
    PRAGMA busy_timeout = ${DATABASE_BUSY_TIMEOUT_MS};
  `);
}

async function migrateWebDatabase(database: SQLiteDatabase): Promise<void> {
  await database.execAsync(`
    CREATE TABLE IF NOT EXISTS "__drizzle_migrations" (
      id SERIAL PRIMARY KEY,
      hash text NOT NULL,
      created_at numeric
    );
  `);

  const lastMigration = await database.getFirstAsync<{ created_at: number | null }>(
    'SELECT created_at FROM "__drizzle_migrations" ORDER BY created_at DESC LIMIT 1',
  );
  const lastCreatedAt = Number(lastMigration?.created_at ?? 0);

  await database.execAsync('BEGIN');
  try {
    for (const entry of migrations.journal.entries) {
      if (lastCreatedAt >= entry.when) continue;

      const migration = migrations.migrations[`m${entry.idx.toString().padStart(4, '0')}`];
      if (!migration) throw new Error(`Migration local ausente: ${entry.tag}`);

      for (const statement of migration.split('--> statement-breakpoint')) {
        if (statement.trim()) await database.execAsync(statement);
      }
      await database.runAsync(
        'INSERT INTO "__drizzle_migrations" ("hash", "created_at") VALUES (?, ?)',
        '',
        entry.when,
      );
    }
    await database.execAsync('COMMIT');
  } catch (error) {
    await database.execAsync('ROLLBACK').catch(() => undefined);
    throw error;
  }
}

async function createEnvironment(): Promise<DatabaseEnvironment> {
  let sqlite: SQLiteDatabase | null = null;
  try {
    sqlite = await openDatabaseAsync(DATABASE_NAME);
    await configure(sqlite);
    const drizzleDatabase = drizzle(sqlite, { schema });
    try {
      await sqlite.execAsync('PRAGMA foreign_keys = OFF;');
      if (Platform.OS === 'web') await migrateWebDatabase(sqlite);
      else await migrate(drizzleDatabase, migrations);
      await sqlite.execAsync('PRAGMA foreign_keys = ON;');
      const violations = await sqlite.getAllAsync('PRAGMA foreign_key_check;');
      if (violations.length) {
        throw new Error('A migration deixou referências inválidas no banco local.');
      }
    } catch (error) {
      await sqlite.execAsync('PRAGMA foreign_keys = ON;').catch(() => undefined);
      throw new AppDatabaseError('MIGRATION_FAILED', 'Não foi possível atualizar o banco local.', {
        cause: error,
      });
    }
    const executor = new ExpoSqlExecutor(sqlite);
    const workspace = await new WorkspaceRepository(executor).initializeLocal();
    return { sqlite, drizzle: drizzleDatabase, executor, workspace };
  } catch (error) {
    if (sqlite) await sqlite.closeAsync().catch(() => undefined);
    if (error instanceof AppDatabaseError) throw error;
    throw new AppDatabaseError(
      'DATABASE_INITIALIZATION_FAILED',
      'Não foi possível preparar o banco local.',
      { cause: error },
    );
  }
}

export function initializeDatabase(): Promise<DatabaseEnvironment> {
  environmentPromise ??= createEnvironment().catch((error: unknown) => {
    environmentPromise = null;
    throw error;
  });
  return environmentPromise;
}

export function resetDatabaseInitializationForRetry(): void {
  environmentPromise = null;
}
