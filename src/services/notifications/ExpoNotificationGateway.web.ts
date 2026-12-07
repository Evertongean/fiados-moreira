import type {
  NotificationGateway,
  NotificationPermissionState,
  NotificationScheduleContent,
  ScheduledDeviceNotification,
} from '@/features/notifications/domain/notificationTypes';

const WEB_PERMISSION: NotificationPermissionState = {
  granted: false,
  canAskAgain: false,
};

export class ExpoNotificationGateway implements NotificationGateway {
  async getPermission(): Promise<NotificationPermissionState> {
    return WEB_PERMISSION;
  }

  async requestPermission(): Promise<NotificationPermissionState> {
    return WEB_PERMISSION;
  }

  async ensureChannels(): Promise<void> {}

  async scheduleAt(_content: NotificationScheduleContent, _date: Date): Promise<string> {
    throw new Error('NOTIFICATIONS_UNAVAILABLE_ON_WEB');
  }

  async scheduleWeeklyAt(_content: NotificationScheduleContent, _date: Date): Promise<string> {
    throw new Error('NOTIFICATIONS_UNAVAILABLE_ON_WEB');
  }

  async cancel(_identifier: string): Promise<void> {}

  async listScheduled(): Promise<ScheduledDeviceNotification[]> {
    return [];
  }

  async listPresentedReminderIds(): Promise<string[]> {
    return [];
  }
}

export function configureForegroundNotifications(): void {}
