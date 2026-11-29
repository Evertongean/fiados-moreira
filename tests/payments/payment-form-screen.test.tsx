import { fireEvent, screen, userEvent, waitFor } from '@testing-library/react-native';
import { Alert as NativeAlert } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastProvider } from '@/components/ui';
import { PaymentFormScreen } from '@/features/payments/PaymentFormScreen';
import { usePaymentDraftStore } from '@/stores/paymentDraftStore';

import { renderWithTheme } from '../render';

const mockRouter = {
  back: jest.fn(),
  canGoBack: jest.fn(() => true),
  push: jest.fn(),
  replace: jest.fn(),
};
const mockFindOverview = jest.fn();
const mockGetPixKey = jest.fn();
const mockRegisterPayment = jest.fn();
const mockNowIso = jest.fn(() => '2026-11-29T03:15:30.000Z');

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ id: 'debt-test' }),
  useRouter: () => mockRouter,
}));
jest.mock('@/hooks/useDatabase', () => ({
  useDatabase: () => ({
    workspace: { id: 'workspace-test', timezone: 'America/Fortaleza' },
    repositories: { debts: { findOverview: mockFindOverview } },
    services: {
      payments: { register: mockRegisterPayment },
      pixSettings: { getKey: mockGetPixKey },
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
  totalCents: 1_000,
  serviceDate: '2026-11-29',
  dueDate: '2026-12-29',
  notes: null,
  canceledAt: null,
  cancellationReason: null,
  createdAt: '2026-11-29T02:00:00.000Z',
  updatedAt: '2026-11-29T02:00:00.000Z',
  customerName: 'Matheus Moreira',
  summary: {
    originalCents: 1_000,
    grossPaidCents: 0,
    reversedCents: 0,
    netPaidCents: 0,
    pendingCents: 1_000,
    paidPercentage: 0,
    isPaid: false,
  },
  status: { financialStatus: 'pending', isOverdue: false },
};

const safeAreaMetrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 44, right: 0, bottom: 34, left: 0 },
};

describe('PaymentFormScreen', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    usePaymentDraftStore.getState().reset();
    mockFindOverview.mockResolvedValue(debt);
    mockGetPixKey.mockResolvedValue('oficina@example.com');
    mockRegisterPayment.mockResolvedValue({ id: 'payment-test' });
  });

  afterEach(() => {
    jest.runOnlyPendingTimers();
    jest.useRealTimers();
  });

  it('records the device instant only when the payment is confirmed', async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    await renderWithTheme(
      <SafeAreaProvider initialMetrics={safeAreaMetrics}>
        <ToastProvider>
          <PaymentFormScreen />
        </ToastProvider>
      </SafeAreaProvider>,
    );

    await waitFor(() => expect(screen.getByText('Saldo pendente atual')).toBeOnTheScreen());
    expect(screen.queryByLabelText('Data do pagamento *')).not.toBeOnTheScreen();

    const reviewButton = screen.getByRole('button', { name: 'Revisar pagamento' });
    expect(reviewButton).toHaveStyle({
      backgroundColor: '#245640',
      borderRadius: 12,
      minHeight: 56,
      opacity: 1,
      width: '100%',
    });
    expect(reviewButton).toHaveProp(
      'accessibilityState',
      expect.objectContaining({ disabled: true }),
    );

    fireEvent.changeText(screen.getByLabelText('Valor do pagamento *'), 'R$ 10,00');
    await user.press(screen.getByRole('radio', { name: 'Dinheiro' }));
    await waitFor(() =>
      expect(reviewButton).toHaveProp(
        'accessibilityState',
        expect.objectContaining({ disabled: false }),
      ),
    );

    await user.press(screen.getByRole('button', { name: 'Revisar pagamento' }));
    await waitFor(() => expect(screen.getByText('Registrar este pagamento?')).toBeOnTheScreen());
    expect(mockNowIso).not.toHaveBeenCalled();

    await user.press(screen.getByRole('button', { name: 'Confirmar pagamento' }));
    await waitFor(() => expect(mockRegisterPayment).toHaveBeenCalledTimes(1));
    expect(mockNowIso).toHaveBeenCalledTimes(1);
    expect(mockRegisterPayment).toHaveBeenCalledWith(
      'workspace-test',
      expect.objectContaining({
        debtId: 'debt-test',
        amountCents: 1_000,
        paymentMethod: 'cash',
        paidAt: '2026-11-29T03:15:30.000Z',
      }),
    );
    await waitFor(() =>
      expect(mockRouter.replace).toHaveBeenCalledWith({
        pathname: '/payments/[id]',
        params: { id: 'payment-test' },
      }),
    );
  });

  it('blocks Pix and points to settings when the receiver key is missing', async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    const alert = jest.spyOn(NativeAlert, 'alert').mockImplementation(() => undefined);
    mockGetPixKey.mockResolvedValue(null);
    await renderWithTheme(
      <SafeAreaProvider initialMetrics={safeAreaMetrics}>
        <ToastProvider>
          <PaymentFormScreen />
        </ToastProvider>
      </SafeAreaProvider>,
    );

    await waitFor(() => expect(screen.getByText('Saldo pendente atual')).toBeOnTheScreen());
    fireEvent.changeText(screen.getByLabelText('Valor do pagamento *'), 'R$ 10,00');
    await user.press(screen.getByRole('radio', { name: 'Pix' }));
    await user.press(screen.getByRole('button', { name: 'Revisar pagamento' }));

    await waitFor(() =>
      expect(alert).toHaveBeenCalledWith(
        'Chave Pix não cadastrada',
        'Cadastre a chave Pix do recebedor em Ajustes → Pix antes de continuar.',
        expect.arrayContaining([expect.objectContaining({ text: 'Ir para ajustes' })]),
      ),
    );
    expect(mockRouter.push).not.toHaveBeenCalled();
    expect(usePaymentDraftStore.getState().pix).toBeNull();
  });

  it('opens the QR Code step with the validated Pix draft', async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    await renderWithTheme(
      <SafeAreaProvider initialMetrics={safeAreaMetrics}>
        <ToastProvider>
          <PaymentFormScreen />
        </ToastProvider>
      </SafeAreaProvider>,
    );

    await waitFor(() => expect(screen.getByText('Saldo pendente atual')).toBeOnTheScreen());
    fireEvent.changeText(screen.getByLabelText('Valor do pagamento *'), 'R$ 5,00');
    await user.press(screen.getByRole('radio', { name: 'Pix' }));
    await user.press(screen.getByRole('button', { name: 'Revisar pagamento' }));

    await waitFor(() =>
      expect(mockRouter.push).toHaveBeenCalledWith({
        pathname: '/debts/[id]/payment/pix',
        params: { id: 'debt-test' },
      }),
    );
    expect(usePaymentDraftStore.getState().pix).toEqual(
      expect.objectContaining({ debtId: 'debt-test', amountCents: 500, notes: '' }),
    );
    expect(mockRegisterPayment).not.toHaveBeenCalled();
  });
});
