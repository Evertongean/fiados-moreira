import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react';

import { useDatabase } from '@/hooks/useDatabase';

interface NotificationContextValue {
  unreadCount: number;
  refreshNotifications: () => Promise<void>;
}

const NotificationContext = createContext<NotificationContextValue>({
  unreadCount: 0,
  refreshNotifications: async () => undefined,
});

export function NotificationProvider({ children }: PropsWithChildren) {
  const { workspace, repositories, services } = useDatabase();
  const [unreadCount, setUnreadCount] = useState(0);
  const reconciling = useRef<Promise<void> | null>(null);

  const refreshNotifications = useCallback(async () => {
    if (!reconciling.current) {
      reconciling.current = services.reminders
        .reconcile(workspace.id, workspace.timezone)
        .then(async () => {
          setUnreadCount(await repositories.reminders.countUnread(workspace.id));
        })
        .catch(() => undefined)
        .finally(() => {
          reconciling.current = null;
        });
    }
    await reconciling.current;
  }, [repositories.reminders, services.reminders, workspace.id, workspace.timezone]);

  useEffect(() => {
    void refreshNotifications();
  }, [refreshNotifications]);

  return (
    <NotificationContext.Provider value={{ unreadCount, refreshNotifications }}>
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications(): NotificationContextValue {
  return useContext(NotificationContext);
}
