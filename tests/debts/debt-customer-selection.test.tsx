import { screen, userEvent } from '@testing-library/react-native';

import { DebtCustomerSelection } from '@/features/debts/components/DebtCustomerSelection';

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

describe('DebtCustomerSelection', () => {
  it('searches by phone and selects an existing customer', async () => {
    const onSelectCustomer = jest.fn();
    const user = userEvent.setup();
    await renderWithTheme(
      <DebtCustomerSelection
        customers={[customer]}
        onCreateCustomer={jest.fn()}
        onSelectCustomer={onSelectCustomer}
      />,
    );

    await user.type(screen.getByLabelText('Buscar cliente existente'), '999999999');
    await user.press(screen.getByRole('button', { name: 'Selecionar Matheus Moreira' }));

    expect(onSelectCustomer).toHaveBeenCalledWith(customer);
  });

  it('renders the new customer action as a filled green button', async () => {
    const onCreateCustomer = jest.fn();
    const user = userEvent.setup();
    await renderWithTheme(
      <DebtCustomerSelection
        customers={[]}
        onCreateCustomer={onCreateCustomer}
        onSelectCustomer={jest.fn()}
      />,
    );

    const button = screen.getByRole('button', { name: 'Novo cliente' });
    expect(button).toHaveStyle({ backgroundColor: '#245640', borderRadius: 12, opacity: 1 });
    expect(screen.getByText('Novo cliente')).toHaveStyle({ color: '#FFFFFF', fontWeight: '600' });

    await user.press(button);
    expect(onCreateCustomer).toHaveBeenCalledTimes(1);
  });
});
