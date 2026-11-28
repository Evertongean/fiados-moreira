import { screen, userEvent, waitFor } from '@testing-library/react-native';

import { NewDebtCustomerScreen } from '@/features/debts/NewDebtCustomerScreen';
import { useNewDebtDraftStore } from '@/stores/newDebtDraftStore';

import { renderWithTheme } from '../render';

const mockRouter = {
  back: jest.fn(),
  canGoBack: jest.fn(() => true),
  replace: jest.fn(),
};

jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));

describe('NewDebtCustomerScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useNewDebtDraftStore.getState().reset();
  });

  it('validates and preserves the customer draft before returning to the debt form', async () => {
    const user = userEvent.setup();
    await renderWithTheme(<NewDebtCustomerScreen />);

    expect(screen.queryByText('Cadastro offline')).not.toBeOnTheScreen();
    expect(screen.getByLabelText('Nome completo *')).toBeOnTheScreen();
    expect(screen.getByLabelText('Telefone/WhatsApp (opcional)')).toBeOnTheScreen();
    expect(screen.getByLabelText('Endereço (opcional)')).toBeOnTheScreen();

    await user.type(screen.getByLabelText('Nome completo *'), 'Maria da Silva');
    await user.type(screen.getByLabelText('Telefone/WhatsApp (opcional)'), '84999991111');
    await user.type(screen.getByLabelText('Endereço (opcional)'), 'Rua Principal, 10');
    await user.press(screen.getByRole('button', { name: 'Continuar' }));

    await waitFor(() => expect(mockRouter.back).toHaveBeenCalledTimes(1));
    expect(useNewDebtDraftStore.getState()).toMatchObject({
      customer: {
        name: 'Maria da Silva',
        phone: '84999991111',
        address: 'Rua Principal, 10',
      },
      customerCompletionVersion: 1,
    });
  });
});
