import { screen, userEvent, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastProvider } from '@/components/ui';
import { PixPaymentScreen } from '@/features/payments/PixPaymentScreen';
import { usePaymentDraftStore } from '@/stores/paymentDraftStore';

import { renderWithTheme } from '../render';

const mockRouter = {
  back: jest.fn(),
  push: jest.fn(),
  replace: jest.fn(),
};
const mockFindOverview = jest.fn();
const mockGetPixKey = jest.fn();
const mockRegisterPayment = jest.fn();
const mockCopy = jest.fn();
const mockNowIso = jest.fn(() => '2026-11-29T04:30:00.000Z');
const mockDebtRepository = { findOverview: mockFindOverview };
const mockPixSettingsService = { getKey: mockGetPixKey };
const mockPaymentService = { register: mockRegisterPayment };

jest.mock('expo-router', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  return {
    useFocusEffect: (callback: () => void | (() => void)) => React.useEffect(callback, [callback]),
    useLocalSearchParams: () => ({ id: 'debt-test' }),
    useRouter: () => mockRouter,
  };
});
jest.mock('expo-clipboard', () => ({ setStringAsync: (value: string) => mockCopy(value) }));
jest.mock('react-native-qrcode-svg', () => ({
  __esModule: true,
  default: ({ value }: { value: string }) => {
    const { View } = jest.requireActual<typeof import('react-native')>('react-native');
    return <View accessibilityLabel="QR Pix renderizado" accessibilityValue={{ text: value }} />;
  },
}));
jest.mock('@/hooks/useDatabase', () => ({
  useDatabase: () => ({
    workspace: {
      id: 'workspace-test',
      name: 'Fiados Moreira',
      timezone: 'America/Fortaleza',
    },
    repositories: { debts: mockDebtRepository },
    services: {
      payments: mockPaymentService,
      pixSettings: mockPixSettingsService,
    },
  }),
}));
jest.mock('@/utils/date', () => ({
  ...jest.requireActual('@/utils/date'),
  nowIso: () => mockNowIso(),
}));

const debt = {
  id: 'debt-test',
  workspaceId: 'workspace-test',
  customerId: 'customer-test',
  description: 'Troca de óleo',
  totalCents: 2_000,
  serviceDate: '2026-11-29',
  dueDate: '2026-12-29',
  notes: null,
  canceledAt: null,
  cancellationReason: null,
  createdAt: '2026-11-29T02:00:00.000Z',
  updatedAt: '2026-11-29T02:00:00.000Z',
  customerName: 'Matheus Moreira',
  summary: {
    originalCents: 2_000,
    grossPaidCents: 0,
    reversedCents: 0,
    netPaidCents: 0,
    pendingCents: 2_000,
    paidPercentage: 0,
    isPaid: false,
  },
  status: { financialStatus: 'pending', isOverdue: false },
};

const safeAreaMetrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 44, right: 0, bottom: 34, left: 0 },
};

describe('PixPaymentScreen', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    usePaymentDraftStore.getState().setPix({
      debtId: 'debt-test',
      operationId: 'operation-test',
      amountCents: 2_000,
      notes: 'Pagamento confirmado no banco',
    });
    mockFindOverview.mockResolvedValue(debt);
    mockGetPixKey.mockResolvedValue('oficina@example.com');
    mockRegisterPayment.mockResolvedValue({ id: 'payment-test' });
    mockCopy.mockResolvedValue(undefined);
  });

  afterEach(() => {
    jest.runOnlyPendingTimers();
    jest.useRealTimers();
  });

  it('shows the QR Code and registers Pix only after explicit confirmation', async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    await renderWithTheme(
      <SafeAreaProvider initialMetrics={safeAreaMetrics}>
        <ToastProvider>
          <PixPaymentScreen />
        </ToastProvider>
      </SafeAreaProvider>,
    );

    await waitFor(() => expect(screen.getByText('Pagamento via Pix')).toBeOnTheScreen());
    expect(screen.getByText('R$ 20,00')).toBeOnTheScreen();
    expect(screen.getByText('Matheus Moreira')).toBeOnTheScreen();
    expect(screen.getByText('Troca de óleo')).toBeOnTheScreen();
    expect(screen.getByText('oficina@example.com')).toBeOnTheScreen();
    expect(screen.getByLabelText('QR Pix renderizado')).toHaveProp(
      'accessibilityValue',
      expect.objectContaining({ text: expect.stringContaining('540520.00') }),
    );

    await user.press(screen.getByRole('button', { name: 'Copiar código Pix' }));
    expect(mockCopy).toHaveBeenCalledWith(expect.stringContaining('0014br.gov.bcb.pix'));

    await user.press(screen.getByRole('button', { name: 'Pagamento realizado' }));
    expect(screen.getByText('Registrar este pagamento?')).toBeOnTheScreen();
    expect(screen.getByText('R$ 20,00 via Pix. O saldo ficará em R$ 0,00.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Cancelar confirmação' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Confirmar pagamento' })).toHaveStyle({
      backgroundColor: '#245640',
      borderRadius: 12,
    });
    expect(mockRegisterPayment).not.toHaveBeenCalled();

    await user.press(screen.getByRole('button', { name: 'Confirmar pagamento' }));
    await waitFor(() => expect(mockRegisterPayment).toHaveBeenCalledTimes(1));
    expect(mockRegisterPayment).toHaveBeenCalledWith('workspace-test', {
      operationId: 'operation-test',
      debtId: 'debt-test',
      amountCents: 2_000,
      paymentMethod: 'pix',
      paidAt: '2026-11-29T04:30:00.000Z',
      notes: 'Pagamento confirmado no banco',
    });
    expect(usePaymentDraftStore.getState().pix).toBeNull();
    await waitFor(() =>
      expect(mockRouter.replace).toHaveBeenCalledWith({
        pathname: '/payments/[id]',
        params: { id: 'payment-test' },
      }),
    );
  });
});
