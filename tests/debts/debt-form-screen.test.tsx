import { fireEvent, screen, userEvent, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ToastProvider } from '@/components/ui';
import { DebtFormScreen } from '@/features/debts/DebtFormScreen';
import { calculateSuggestedDueDate } from '@/features/debts/domain/debtUtils';
import { useNewDebtDraftStore } from '@/stores/newDebtDraftStore';

import { renderWithTheme } from '../render';

const customer = {
  id: '6b05c50a-44cf-4d95-80a7-e0ff8b17c1c8',
  workspaceId: 'workspace-test',
  name: 'Matheus Moreira',
  phone: '+5584999999999',
  whatsapp: '+5584999999999',
  address: 'Rua da Oficina, 10',
  notes: null,
  createdAt: '2026-11-26T12:00:00.000Z',
  updatedAt: '2026-11-26T12:00:00.000Z',
  archivedAt: null,
  deletedAt: null,
};

const mockRouter = {
  back: jest.fn(),
  canGoBack: jest.fn(() => true),
  push: jest.fn(),
  replace: jest.fn(),
};
const mockCustomerRepository = {
  findById: jest.fn(),
  list: jest.fn().mockResolvedValue([customer]),
};
const mockDebtRepository = { findById: jest.fn() };

jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));
jest.mock('@/hooks/useDatabase', () => ({
  useDatabase: () => ({
    workspace: { id: 'workspace-test', timezone: 'America/Fortaleza' },
    repositories: {
      customers: mockCustomerRepository,
      debts: mockDebtRepository,
    },
    services: { debts: { create: jest.fn(), createWithNewCustomer: jest.fn(), update: jest.fn() } },
  }),
}));

const safeAreaMetrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 44, right: 0, bottom: 34, left: 0 },
};

function renderFlow() {
  return renderWithTheme(
    <SafeAreaProvider initialMetrics={safeAreaMetrics}>
      <ToastProvider>
        <DebtFormScreen mode="create" />
      </ToastProvider>
    </SafeAreaProvider>,
  );
}

describe('DebtFormScreen creation flow', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockCustomerRepository.list.mockResolvedValue([customer]);
    useNewDebtDraftStore.getState().reset();
  });

  it('starts with only customer selection and opens the separate new customer route', async () => {
    const user = userEvent.setup();
    await renderFlow();

    await waitFor(() =>
      expect(screen.getByLabelText('Buscar cliente existente')).toBeOnTheScreen(),
    );
    expect(mockCustomerRepository.list).toHaveBeenCalledWith('workspace-test', {
      status: 'active',
      sort: 'name_asc',
    });
    expect(screen.getByText('Clientes cadastrados')).toBeOnTheScreen();
    expect(screen.getByText('1 cliente')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Selecionar Matheus Moreira' })).toBeOnTheScreen();
    expect(screen.queryByText('Cadastro offline')).not.toBeOnTheScreen();
    expect(screen.queryByLabelText('Nome completo *')).not.toBeOnTheScreen();
    expect(screen.queryByLabelText('Descrição do serviço ou produto *')).not.toBeOnTheScreen();

    await user.press(screen.getByRole('button', { name: 'Novo cliente' }));
    expect(mockRouter.push).toHaveBeenCalledWith('/debts/new-customer');
  });

  it('advances after selecting a customer and keeps debt data when changing the selection', async () => {
    const user = userEvent.setup();
    await renderFlow();

    await waitFor(() =>
      expect(screen.getByLabelText('Buscar cliente existente')).toBeOnTheScreen(),
    );
    await user.type(screen.getByLabelText('Buscar cliente existente'), 'Matheus');
    await user.press(screen.getByRole('button', { name: 'Selecionar Matheus Moreira' }));

    await user.type(screen.getByLabelText('Descrição do serviço ou produto *'), 'Troca de óleo');
    await user.press(screen.getByRole('button', { name: 'Trocar cliente' }));

    expect(screen.getByLabelText('Buscar cliente existente')).toBeOnTheScreen();
    await user.type(screen.getByLabelText('Buscar cliente existente'), '999999999');
    await user.press(screen.getByRole('button', { name: 'Selecionar Matheus Moreira' }));

    expect(screen.getByLabelText('Descrição do serviço ou produto *')).toHaveProp(
      'value',
      'Troca de óleo',
    );
  });

  it('suggests a due date and preserves manual customization when the service date changes', async () => {
    const user = userEvent.setup();
    await renderFlow();

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Selecionar Matheus Moreira' })).toBeOnTheScreen(),
    );
    await user.press(screen.getByRole('button', { name: 'Selecionar Matheus Moreira' }));

    const serviceDate = screen.getByLabelText('Data do fiado *');
    const dueDate = screen.getByLabelText('Data de vencimento (opcional)');
    expect(dueDate).toHaveProp(
      'value',
      calculateSuggestedDueDate(serviceDate.props.value as string),
    );

    fireEvent.changeText(serviceDate, '31/01/2027');
    await waitFor(() =>
      expect(screen.getByLabelText('Data de vencimento (opcional)')).toHaveProp(
        'value',
        '28/02/2027',
      ),
    );

    fireEvent.changeText(screen.getByLabelText('Data de vencimento (opcional)'), '15/03/2027');
    await waitFor(() =>
      expect(screen.getByLabelText('Data de vencimento (opcional)')).toHaveProp(
        'value',
        '15/03/2027',
      ),
    );
    fireEvent.changeText(screen.getByLabelText('Data do fiado *'), '01/02/2027');
    await waitFor(() =>
      expect(screen.getByLabelText('Data de vencimento (opcional)')).toHaveProp(
        'value',
        '15/03/2027',
      ),
    );

    fireEvent.changeText(screen.getByLabelText('Data de vencimento (opcional)'), '');
    await waitFor(() =>
      expect(screen.getByLabelText('Data de vencimento (opcional)')).toHaveProp('value', ''),
    );
    fireEvent.changeText(screen.getByLabelText('Data do fiado *'), '02/02/2027');
    await waitFor(() =>
      expect(screen.getByLabelText('Data de vencimento (opcional)')).toHaveProp('value', ''),
    );
  });

  it('renders save as a complete green button and cancel as a secondary action', async () => {
    const user = userEvent.setup();
    await renderFlow();

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Selecionar Matheus Moreira' })).toBeOnTheScreen(),
    );
    await user.press(screen.getByRole('button', { name: 'Selecionar Matheus Moreira' }));

    const saveButton = screen.getByRole('button', { name: 'Salvar fiado' });
    expect(saveButton).toHaveStyle({
      backgroundColor: '#245640',
      borderRadius: 12,
      minHeight: 56,
      opacity: 1,
      width: '100%',
    });
    expect(screen.getByText('Salvar fiado')).toHaveStyle({
      color: '#FFFFFF',
      fontWeight: '600',
      textAlign: 'center',
    });
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeOnTheScreen();
  });
});
