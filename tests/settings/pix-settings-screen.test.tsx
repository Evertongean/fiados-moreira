import { fireEvent, screen, userEvent, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastProvider } from '@/components/ui';
import { PixSettingsScreen } from '@/features/settings/PixSettingsScreen';

import { renderWithTheme } from '../render';

const mockGetKey = jest.fn();
const mockSaveKey = jest.fn();
const mockPixSettingsService = { getKey: mockGetKey, saveKey: mockSaveKey };

jest.mock('expo-router', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  return {
    useFocusEffect: (callback: () => void | (() => void)) => React.useEffect(callback, [callback]),
    useRouter: () => ({ back: jest.fn(), canGoBack: () => true, replace: jest.fn() }),
  };
});
jest.mock('@/hooks/useDatabase', () => ({
  useDatabase: () => ({
    workspace: { id: 'workspace-test' },
    services: { pixSettings: mockPixSettingsService },
  }),
}));

const safeAreaMetrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 44, right: 0, bottom: 34, left: 0 },
};

describe('PixSettingsScreen', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    mockGetKey.mockResolvedValue('old@example.com');
    mockSaveKey.mockResolvedValue('new@example.com');
  });

  afterEach(() => {
    jest.runOnlyPendingTimers();
    jest.useRealTimers();
  });

  it('loads and updates the local receiver key', async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    await renderWithTheme(
      <SafeAreaProvider initialMetrics={safeAreaMetrics}>
        <ToastProvider>
          <PixSettingsScreen />
        </ToastProvider>
      </SafeAreaProvider>,
    );

    const input = await screen.findByLabelText('Chave Pix');
    expect(input).toHaveProp('value', 'old@example.com');
    expect(input).toHaveProp('placeholder', 'CPF, e-mail, telefone ou chave aleatória');

    fireEvent.changeText(input, 'NEW@EXAMPLE.COM');
    await user.press(screen.getByRole('button', { name: 'Salvar chave Pix' }));

    await waitFor(() =>
      expect(mockSaveKey).toHaveBeenCalledWith('workspace-test', 'new@example.com'),
    );
    expect(screen.getByLabelText('Chave Pix')).toHaveProp('value', 'new@example.com');
  });
});
