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

const antonio = {
  ...customer,
  id: '1a8d187b-c739-49ea-9e33-85009104f58f',
  name: 'Antônio Silva',
  phone: '+5584999991111',
  whatsapp: null,
};

const carlos = {
  ...customer,
  id: '44be60e2-75b0-47c4-b841-a5c8cba7278f',
  name: 'Carlos Santos',
  phone: null,
  whatsapp: null,
};

describe('DebtCustomerSelection', () => {
  it('shows every customer immediately in alphabetical order with the result count', async () => {
    await renderWithTheme(
      <DebtCustomerSelection
        customers={[customer, carlos, antonio]}
        onCreateCustomer={jest.fn()}
        onSelectCustomer={jest.fn()}
      />,
    );

    expect(screen.getByText('Clientes cadastrados')).toBeOnTheScreen();
    expect(screen.getByText('3 clientes')).toBeOnTheScreen();
    const buttons = screen.getAllByRole('button');
    expect(buttons.map(({ props }) => props.accessibilityLabel)).toEqual([
      'Novo cliente',
      'Selecionar Antônio Silva',
      'Selecionar Carlos Santos',
      'Selecionar Matheus Moreira',
    ]);
    expect(screen.getByText('(84) 99999-1111')).toBeOnTheScreen();
    expect(screen.getByText('Selecionar cliente')).toBeOnTheScreen();
  });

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

  it('filters without accents and restores the complete sorted list when cleared', async () => {
    const user = userEvent.setup();
    await renderWithTheme(
      <DebtCustomerSelection
        customers={[customer, carlos, antonio]}
        onCreateCustomer={jest.fn()}
        onSelectCustomer={jest.fn()}
      />,
    );

    const search = screen.getByLabelText('Buscar cliente existente');
    await user.type(search, 'antonio');
    expect(screen.getByRole('button', { name: 'Selecionar Antônio Silva' })).toBeOnTheScreen();
    expect(
      screen.queryByRole('button', { name: 'Selecionar Carlos Santos' }),
    ).not.toBeOnTheScreen();
    expect(screen.getByText('1 cliente')).toBeOnTheScreen();

    await user.clear(search);
    expect(screen.getByText('3 clientes')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Selecionar Carlos Santos' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Selecionar Matheus Moreira' })).toBeOnTheScreen();
  });

  it('shows the correct empty message for no customers and no search matches', async () => {
    const user = userEvent.setup();
    const view = await renderWithTheme(
      <DebtCustomerSelection
        customers={[]}
        onCreateCustomer={jest.fn()}
        onSelectCustomer={jest.fn()}
      />,
    );
    expect(screen.getByText('Nenhum cliente cadastrado.')).toBeOnTheScreen();

    view.rerender(
      <DebtCustomerSelection
        customers={[customer]}
        onCreateCustomer={jest.fn()}
        onSelectCustomer={jest.fn()}
      />,
    );
    await user.type(screen.getByLabelText('Buscar cliente existente'), 'inexistente');
    expect(
      screen.getByText('Nenhum cliente encontrado. Tente outro nome ou telefone.'),
    ).toBeOnTheScreen();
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
