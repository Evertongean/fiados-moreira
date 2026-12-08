import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { BackupScreen } from '@/features/backup/BackupScreen';

import { renderWithTheme } from '../render';

const mockSummary = {
  customers: 3,
  vehicles: 1,
  debts: 2,
  payments: 1,
  totalReceivableCents: 51_000,
  hasData: true,
};
const mockPreview = {
  createdAt: '2026-12-07T20:30:00.000Z',
  summary: mockSummary,
  hasLocalData: true,
};
const mockRestore = jest.fn().mockResolvedValue({ workspace: { id: 'restored-workspace' } });
const mockActivate = jest.fn();
const mockSettings = { get: jest.fn().mockResolvedValue('off') };
const mockDb = {
  executor: {},
  workspace: { id: 'workspace' },
  repositories: { settings: mockSettings },
  activateRestoredWorkspace: mockActivate,
};

jest.mock('expo-router', () => ({
  useFocusEffect: (callback: () => void) => require('react').useEffect(callback, [callback]),
  useRouter: () => ({ canGoBack: () => false, replace: jest.fn() }),
}));
jest.mock('@/hooks/useDatabase', () => ({ useDatabase: () => mockDb }));
jest.mock('@/components/ui/Toast', () => ({ useToast: () => ({ showToast: jest.fn() }) }));
jest.mock('@/features/notifications/NotificationProvider', () => ({
  useNotifications: () => ({ unreadCount: 0 }),
}));
jest.mock('@/database/client', () => ({ LOCAL_SCHEMA_VERSION: 4 }));
jest.mock('@/features/backup/BackupService', () => ({
  BackupService: jest.fn(() => ({
    overview: async () => ({ summary: mockSummary, lastExportAt: null }),
    preview: async () => mockPreview,
    restore: mockRestore,
  })),
}));
jest.mock('@/services/backup/ExpoBackupReminder', () => ({}));
jest.mock('@/services/backup/ExpoBackupFiles', () => ({
  ExpoBackupFiles: jest.fn(() => ({
    recoveryFiles: () => [],
    pick: async () => ({ name: 'teste.fmbak', bytes: Uint8Array.of(1) }),
  })),
}));

it('shows the validated summary and waits for an explicit replacement confirmation', async () => {
  await renderWithTheme(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 0, bottom: 0, left: 0, right: 0 },
      }}
    >
      <BackupScreen />
    </SafeAreaProvider>,
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Importar backup' }));
  await fireEvent.changeText(
    await screen.findByLabelText('Senha do backup'),
    'Senha de teste offline',
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Validar arquivo' }));
  expect(await screen.findByText('Arquivo validado')).toBeOnTheScreen();
  expect(screen.getByText('R$ 510,00')).toBeOnTheScreen();
  expect(screen.getByText(/Existem registros neste aparelho/)).toBeOnTheScreen();
  expect(mockRestore).not.toHaveBeenCalled();

  await fireEvent.press(screen.getByRole('button', { name: 'Confirmar restauração' }));
  await waitFor(() => expect(mockActivate).toHaveBeenCalledWith({ id: 'restored-workspace' }));
  expect(mockRestore).toHaveBeenCalledWith(mockPreview, 'Senha de teste offline', 'light');
});
