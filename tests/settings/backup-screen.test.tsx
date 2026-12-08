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
const mockExport = jest
  .fn()
  .mockResolvedValue({ name: 'teste.fmbak', uri: 'file:///cache/teste.fmbak' });
const mockSave = jest.fn();
const mockShare = jest.fn();
const mockToast = jest.fn();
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
  usePreventRemove: jest.fn(),
  useRouter: () => ({ canGoBack: () => false, replace: jest.fn() }),
}));
jest.mock('@/hooks/useDatabase', () => ({ useDatabase: () => mockDb }));
jest.mock('@/components/ui/Toast', () => ({ useToast: () => ({ showToast: mockToast }) }));
jest.mock('@/features/notifications/NotificationProvider', () => ({
  useNotifications: () => ({ unreadCount: 0 }),
}));
jest.mock('@/database/client', () => ({ LOCAL_SCHEMA_VERSION: 4 }));
jest.mock('@/features/backup/BackupService', () => ({
  BackupService: jest.fn(() => ({
    overview: async () => ({ summary: mockSummary, lastExportAt: null }),
    export: mockExport,
    preview: async () => mockPreview,
    restore: mockRestore,
  })),
}));
jest.mock('@/services/backup/ExpoBackupReminder', () => ({}));
jest.mock('@/services/backup/ExpoBackupFiles', () => ({
  ExpoBackupFiles: jest.fn(() => ({
    recoveryFiles: () => [],
    save: (...args: unknown[]) => mockSave(...args),
    share: (...args: unknown[]) => mockShare(...args),
    pick: async () => ({ name: 'teste.fmbak', bytes: Uint8Array.of(1) }),
  })),
}));

async function renderBackup() {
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
}

beforeEach(() => jest.clearAllMocks());

it('shows the validated summary and waits for an explicit replacement confirmation', async () => {
  await renderBackup();
  await fireEvent.press(screen.getByRole('button', { name: 'Importar dados' }));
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

it('offers a generated file and confirms external saving only after verified writing', async () => {
  await renderBackup();
  await fireEvent.press(screen.getByRole('button', { name: 'Exportar dados' }));
  await fireEvent.changeText(screen.getByLabelText('Senha do backup'), 'Senha de teste offline');
  await fireEvent.changeText(screen.getByLabelText('Confirmar senha'), 'Senha de teste offline');
  await fireEvent.press(screen.getByRole('button', { name: 'Gerar backup' }));
  expect(await screen.findByText('Backup gerado')).toBeOnTheScreen();
  expect(mockShare).not.toHaveBeenCalled();
  expect(mockToast).not.toHaveBeenCalled();

  mockSave.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  await fireEvent.press(screen.getByRole('button', { name: 'Salvar no celular' }));
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Salvar no celular' })).toBeEnabled(),
  );
  expect(mockSave).toHaveBeenCalledTimes(1);
  expect(mockToast).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: 'Salvar no celular' }));
  await waitFor(() =>
    expect(mockToast).toHaveBeenCalledWith({
      title: 'Backup salvo no local escolhido.',
      variant: 'success',
    }),
  );
});
