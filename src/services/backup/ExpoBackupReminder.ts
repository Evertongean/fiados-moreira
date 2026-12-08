import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

import type { SettingsRepository } from '@/database/repositories/settings.repository';
import {
  BACKUP_DEVICE_RESET_KEY,
  BACKUP_FREQUENCY_KEY,
  isBackupFrequency,
  type BackupFrequency,
} from '@/features/backup/backupSettings';

const REMINDER_ID = 'fiados-moreira-backup';
const CHANNEL = 'backup';
let pendingReconciliation = Promise.resolve();

async function ensureChannel() {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: 'Lembretes de backup',
      importance: AndroidImportance.DEFAULT,
    });
  }
}

export async function ensureBackupReminder(frequency: BackupFrequency) {
  if (Platform.OS === 'web') return;
  const identifier = `${REMINDER_ID}-${frequency}`;
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  for (const entry of scheduled) {
    if (entry.identifier.startsWith(`${REMINDER_ID}-`) && entry.identifier !== identifier) {
      await Notifications.cancelScheduledNotificationAsync(entry.identifier);
    }
  }
  if (frequency === 'off' || !(await Notifications.getPermissionsAsync()).granted) return;
  if (scheduled.some((entry) => entry.identifier === identifier)) return;
  await ensureChannel();
  await Notifications.scheduleNotificationAsync({
    identifier,
    content: {
      title: 'Lembrete de backup',
      body: 'Exporte uma cópia dos dados do Fiados Moreira.',
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: Number(frequency) * 86_400,
      repeats: true,
      channelId: CHANNEL,
    },
  });
}

export async function requestBackupReminderPermission(): Promise<boolean> {
  await ensureChannel();
  return (
    (await Notifications.getPermissionsAsync()).granted ||
    (await Notifications.requestPermissionsAsync()).granted
  );
}

async function reconcileDevice(settings: SettingsRepository, workspaceId: string) {
  const shouldReset = await settings.get<boolean>(workspaceId, BACKUP_DEVICE_RESET_KEY);
  if (shouldReset) {
    await Notifications.cancelAllScheduledNotificationsAsync();
    await Notifications.dismissAllNotificationsAsync();
    await Notifications.clearLastNotificationResponseAsync();
    await settings.set(workspaceId, BACKUP_DEVICE_RESET_KEY, false);
  }
  const frequency = await settings.get<unknown>(workspaceId, BACKUP_FREQUENCY_KEY);
  if (isBackupFrequency(frequency)) await ensureBackupReminder(frequency).catch(() => undefined);
}

export function reconcileBackupNotifications(settings: SettingsRepository, workspaceId: string) {
  // The previous and the remounted providers can both refresh around a restore.
  const result = pendingReconciliation.then(() => reconcileDevice(settings, workspaceId));
  pendingReconciliation = result.catch(() => undefined);
  return result;
}
