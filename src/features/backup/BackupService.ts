import { AuditRepository } from '@/database/repositories/audit.repository';
import { BackupRepository, type BackupSummary } from '@/database/repositories/backup.repository';
import { SettingsRepository } from '@/database/repositories/settings.repository';
import { WorkspaceRepository } from '@/database/repositories/workspace.repository';
import type { WorkspaceRow } from '@/database/schema';
import type { SqlExecutor } from '@/database/types/executor';
import type { ThemePreference } from '@/theme/types';
import { createUuid } from '@/utils/uuid';

import { BackupError, type BackupCodec, type BackupData } from './backupFormat';
import { BACKUP_DEVICE_RESET_KEY, BACKUP_LAST_EXPORT_KEY } from './backupSettings';

export type BackupScratch = <T>(
  version: number,
  task: (executor: SqlExecutor, upgrade: () => Promise<void>) => Promise<T>,
) => Promise<T>;

export interface BackupFile {
  name: string;
  uri: string;
}

export interface BackupStorage {
  write(name: string, bytes: Uint8Array, recovery: boolean): Promise<BackupFile>;
}

export interface BackupPreview {
  createdAt: string;
  summary: BackupSummary;
  hasLocalData: boolean;
}

function backupName(createdAt: string, recovery: boolean): string {
  const timestamp = createdAt.slice(0, 16).replace('T', '-').replace(':', '-');
  return `fiados-moreira-${recovery ? 'seguranca' : 'backup'}-${timestamp}.fmbak`;
}

export class BackupService {
  private readonly validated = new WeakMap<BackupPreview, BackupData>();

  constructor(
    private readonly executor: SqlExecutor,
    private readonly schemaVersion: number,
    private readonly scratch: BackupScratch,
    private readonly codec: BackupCodec,
    private readonly files: BackupStorage,
  ) {}

  async overview(workspaceId: string) {
    return this.executor.transaction(async (tx) => ({
      summary: await new BackupRepository(tx).summarize(),
      lastExportAt: await new SettingsRepository(tx).get<string>(
        workspaceId,
        BACKUP_LAST_EXPORT_KEY,
      ),
    }));
  }

  private async snapshot(tx: SqlExecutor, theme: ThemePreference): Promise<BackupData> {
    return {
      schemaVersion: this.schemaVersion,
      createdAt: new Date().toISOString(),
      theme,
      tables: await new BackupRepository(tx).capture(this.schemaVersion),
    };
  }

  private async validate(data: BackupData): Promise<{ data: BackupData; summary: BackupSummary }> {
    if (data.schemaVersion < 1 || data.schemaVersion > this.schemaVersion) {
      throw new BackupError('A versão do banco deste backup é incompatível.');
    }
    try {
      return await this.scratch(data.schemaVersion, async (db, upgrade) => {
        await db.transaction(async (tx) => {
          const repository = new BackupRepository(tx);
          await repository.importRows(data);
          await repository.validate();
        });
        if (data.schemaVersion < this.schemaVersion) await upgrade();
        const repository = new BackupRepository(db);
        await repository.validate();
        return {
          data: {
            ...data,
            schemaVersion: this.schemaVersion,
            tables: await repository.capture(this.schemaVersion),
          },
          summary: await repository.summarize(),
        };
      });
    } catch (cause) {
      throw new BackupError('O backup contém registros inválidos ou inconsistentes.', { cause });
    }
  }

  async export(workspaceId: string, password: string, theme: ThemePreference): Promise<BackupFile> {
    const snapshot = await this.executor.transaction((tx) => this.snapshot(tx, theme));
    await this.validate(snapshot);
    const bytes = await this.codec.seal(snapshot, password);
    const file = await this.files.write(backupName(snapshot.createdAt, false), bytes, false);
    await new SettingsRepository(this.executor)
      .set(workspaceId, BACKUP_LAST_EXPORT_KEY, snapshot.createdAt)
      .catch(() => undefined); // The verified file remains usable if bookkeeping fails.
    return file;
  }

  async preview(bytes: Uint8Array, password: string): Promise<BackupPreview> {
    const decoded = await this.codec.open(bytes, password);
    const { data, summary } = await this.validate(decoded);
    const current = await this.executor.transaction((tx) => new BackupRepository(tx).summarize());
    const preview = { createdAt: data.createdAt, summary, hasLocalData: current.hasData };
    this.validated.set(preview, data);
    return preview;
  }

  async restore(
    preview: BackupPreview,
    password: string,
    theme: ThemePreference,
  ): Promise<{
    workspace: WorkspaceRow;
    theme?: ThemePreference;
    recovery: BackupFile;
  }> {
    const data = this.validated.get(preview);
    if (!data) throw new BackupError('Valide o arquivo antes de restaurar.');
    this.validated.delete(preview);
    try {
      return await this.executor.transaction(async (tx) => {
        let recovery: BackupFile;
        try {
          const current = await this.snapshot(tx, theme);
          await this.validate(current);
          const bytes = await this.codec.seal(current, password);
          recovery = await this.files.write(backupName(current.createdAt, true), bytes, true);
        } catch (cause) {
          throw new BackupError(
            'A cópia de segurança falhou. Os dados do aparelho foram mantidos.',
            {
              cause,
            },
          );
        }
        const repository = new BackupRepository(tx);
        await repository.clear();
        await repository.importRows(data);
        await repository.validate();
        const workspace = await new WorkspaceRepository(tx).getLocal();
        if (!workspace) throw new Error('Restore failed to select a workspace');
        await new AuditRepository(tx).record(workspace.id, {
          entityType: 'backup',
          entityId: workspace.id,
          action: 'restore',
          operationId: createUuid(),
          metadata: { source: 'local_file', backupCreatedAt: data.createdAt },
        });
        await new SettingsRepository(tx).set(workspace.id, BACKUP_DEVICE_RESET_KEY, true);
        return { workspace, theme: data.theme, recovery };
      });
    } catch (error) {
      this.validated.set(preview, data);
      throw error;
    }
  }
}
