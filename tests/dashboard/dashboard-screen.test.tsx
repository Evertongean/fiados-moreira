import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { DashboardScreen } from '@/features/dashboard/DashboardScreen';

import { renderWithTheme } from '../render';

const mockPush = jest.fn();
const mockSnapshot = {
  summary: {
    receivableCents: 125_000,
    overdueCents: 35_000,
    dueTodayCents: 15_000,
    debtorCustomerCount: 3,
    openDebtCount: 4,
    overdueDebtCount: 2,
    monthGrossReceivedCents: 80_000,
    monthReversedCents: 5_000,
    monthNetReceivedCents: 75_000,
  },
  dailyReceipts: [],
  upcomingDebts: [],
  priorityOverdueDebts: [],
  recentActivities: [],
  currentCivilDate: '2026-11-27',
};
const mockGetSnapshot = jest.fn().mockResolvedValue(mockSnapshot);

jest.mock('expo-router', () => ({
  useFocusEffect: (callback: () => void) => require('react').useEffect(callback, [callback]),
  useRouter: () => ({ push: mockPush }),
}));

jest.mock('@/hooks/useDatabase', () => ({
  useDatabase: () => ({
    workspace: { id: 'workspace-dashboard', timezone: 'America/Fortaleza' },
    repositories: { dashboard: { getSnapshot: mockGetSnapshot } },
  }),
}));

describe('dashboard screen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetSnapshot.mockResolvedValue(mockSnapshot);
  });

  it('renders the compact Home without the logo, chart or recent activities', async () => {
    const { unmount } = await renderWithTheme(<DashboardScreen />);

    expect(await screen.findByText('Resumo financeiro')).toBeOnTheScreen();
    expect(screen.getByText('Fiados Moreira')).toBeOnTheScreen();
    expect(screen.getByText('Bem-vindo ao controle da sua oficina')).toBeOnTheScreen();
    expect(screen.queryByRole('image', { name: 'Logotipo Fiados Moreira' })).toBeNull();
    expect(screen.getByText('Total a receber')).toBeOnTheScreen();
    expect(screen.getByText('Total em atraso')).toBeOnTheScreen();
    expect(screen.queryByText('Últimos sete dias')).toBeNull();
    expect(screen.queryByText('Atividades financeiras recentes')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Abrir pesquisa global' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Abrir notificações' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Novo cliente' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Novo fiado' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Registrar pagamento' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Abrir fiados atrasados' })).toHaveStyle({
      minHeight: 104,
      backgroundColor: '#FDE8E8',
      borderColor: '#DC9292',
    });
    expect(screen.getByText('Total em atraso')).toHaveStyle({ color: '#A52D2D' });
    expect(screen.getByText('R$ 350,00')).toHaveStyle({ color: '#A52D2D' });
    expect(screen.getByRole('button', { name: 'Novo fiado' })).toHaveStyle({
      minHeight: 72,
      flex: 1,
      backgroundColor: '#245640',
      borderRadius: 12,
      flexDirection: 'column',
      opacity: 1,
    });
    expect(screen.getByRole('button', { name: 'Registrar pagamento' })).toHaveStyle({
      minHeight: 72,
      flex: 1,
      backgroundColor: '#245640',
      borderRadius: 12,
      flexDirection: 'column',
      opacity: 1,
    });
    expect(screen.getByText('Novo fiado')).toHaveStyle({
      color: '#FFFFFF',
      fontSize: 13,
      fontWeight: '600',
      textAlign: 'center',
    });
    expect(screen.getByText('Novo fiado').parent).toHaveStyle({
      backgroundColor: '#245640',
      flexDirection: 'column',
    });
    expect(screen.getByText('Registrar pagamento')).toHaveStyle({
      color: '#FFFFFF',
      fontSize: 13,
      fontWeight: '600',
      textAlign: 'center',
    });
    expect(screen.getByText('Registrar pagamento').parent).toHaveStyle({
      backgroundColor: '#245640',
      flexDirection: 'column',
    });
    unmount();
  });

  it('keeps the complete overdue card styled when the total is zero', async () => {
    mockGetSnapshot.mockResolvedValue({
      ...mockSnapshot,
      summary: {
        ...mockSnapshot.summary,
        overdueCents: 0,
        overdueDebtCount: 0,
      },
    });

    const { unmount } = await renderWithTheme(<DashboardScreen />);

    expect(await screen.findByText('R$ 0,00')).toHaveStyle({ color: '#A52D2D' });
    expect(screen.getByRole('button', { name: 'Abrir fiados atrasados' })).toHaveStyle({
      minHeight: 104,
      backgroundColor: '#FDE8E8',
      borderColor: '#DC9292',
      borderRadius: 16,
    });
    unmount();
  });

  it('keeps value privacy and quick-action navigation working', async () => {
    const { unmount } = await renderWithTheme(<DashboardScreen />);
    await screen.findByText('Resumo financeiro');

    fireEvent.press(screen.getByRole('button', { name: 'Ocultar valor' }));
    await waitFor(() => expect(screen.getAllByText('R$ ••••••')).toHaveLength(2));

    fireEvent.press(screen.getByText('Novo fiado'));
    fireEvent.press(screen.getByText('Registrar pagamento'));

    expect(mockPush).toHaveBeenNthCalledWith(1, '/debts/new');
    expect(mockPush).toHaveBeenNthCalledWith(2, {
      pathname: '/debts',
      params: { filter: 'open', mode: 'payment' },
    });
    unmount();
  });
});
