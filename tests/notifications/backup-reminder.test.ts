import * as Notifications from 'expo-notifications';

import { SettingsRepository } from '@/database/repositories/settings.repository';
import { WorkspaceRepository } from '@/database/repositories/workspace.repository';
import { BACKUP_DEVICE_RESET_KEY, BACKUP_FREQUENCY_KEY } from '@/features/backup/backupSettings';
import { reconcileBackupNotifications } from '@/services/backup/ExpoBackupReminder';

import { createTestDatabase } from '../database/createTestDatabase';

jest.mock('expo-notifications', () => ({
  AndroidImportance: { DEFAULT: 3 },
  SchedulableTriggerInputTypes: { TIME_INTERVAL: 'timeInterval' },
  cancelAllScheduledNotificationsAsync: jest.fn().mockResolvedValue(undefined),
  dismissAllNotificationsAsync: jest.fn().mockResolvedValue(undefined),
  clearLastNotificationResponseAsync: jest.fn().mockResolvedValue(undefined),
  getAllScheduledNotificationsAsync: jest.fn().mockResolvedValue([]),
  getPermissionsAsync: jest.fn().mockResolvedValue({ granted: true }),
  setNotificationChannelAsync: jest.fn().mockResolvedValue(undefined),
  scheduleNotificationAsync: jest.fn().mockResolvedValue('fiados-moreira-backup-7'),
}));

it('retries incomplete device cleanup before recreating the restored backup reminder', async () => {
  const database = await createTestDatabase();
  try {
    const { id } = await new WorkspaceRepository(database).initializeLocal();
    const settings = new SettingsRepository(database);
    await settings.set(id, BACKUP_DEVICE_RESET_KEY, true);
    await settings.set(id, BACKUP_FREQUENCY_KEY, '7');
    const clear = jest.mocked(Notifications.clearLastNotificationResponseAsync);
    clear.mockRejectedValueOnce(new Error('interrupted'));

    await expect(reconcileBackupNotifications(settings, id)).rejects.toThrow('interrupted');
    expect(await settings.get(id, BACKUP_DEVICE_RESET_KEY)).toBe(true);
    expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();

    jest
      .mocked(Notifications.getAllScheduledNotificationsAsync)
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        {
          identifier: 'fiados-moreira-backup-7',
          content: {} as Notifications.NotificationContent,
          trigger: null,
        },
      ]);
    await Promise.all([
      reconcileBackupNotifications(settings, id),
      reconcileBackupNotifications(settings, id),
    ]);
    expect(await settings.get(id, BACKUP_DEVICE_RESET_KEY)).toBe(false);
    expect(Notifications.cancelAllScheduledNotificationsAsync).toHaveBeenCalledTimes(2);
    expect(Notifications.dismissAllNotificationsAsync).toHaveBeenCalledTimes(2);
    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledTimes(1);
    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        identifier: 'fiados-moreira-backup-7',
        trigger: expect.objectContaining({ seconds: 604_800, repeats: true }),
      }),
    );
  } finally {
    database.close();
  }
});
