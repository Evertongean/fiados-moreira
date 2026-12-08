export const BACKUP_LAST_EXPORT_KEY = 'backup.lastExport';
export const BACKUP_FREQUENCY_KEY = 'backup.frequency';
export const BACKUP_DEVICE_RESET_KEY = 'backup.deviceReset';

export const backupFrequencies = ['1', '7', '15', '30', 'off'] as const;
export type BackupFrequency = (typeof backupFrequencies)[number];

export function isBackupFrequency(value: unknown): value is BackupFrequency {
  return backupFrequencies.some((frequency) => frequency === value);
}
