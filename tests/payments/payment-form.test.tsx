import { zodResolver } from '@hookform/resolvers/zod';
import { fireEvent, screen, userEvent, waitFor } from '@testing-library/react-native';
import { useForm, useWatch } from 'react-hook-form';

import { Button } from '@/components/ui';
import { calculateRemainingAfterPayment } from '@/features/debts/domain/finance';
import { PaymentForm } from '@/features/payments/components/PaymentForm';
import {
  paymentFormSchema,
  type PaymentFormOutput,
  type PaymentFormValues,
} from '@/features/payments/domain/paymentSchemas';

import { renderWithTheme } from '../render';

function Harness({ onSubmit }: { onSubmit: (values: PaymentFormOutput) => void }) {
  const {
    control,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<PaymentFormValues, unknown, PaymentFormOutput>({
    defaultValues: {
      amountCents: null,
      notes: '',
    },
    resolver: zodResolver(paymentFormSchema),
  });
  const amountCents = useWatch({ control, name: 'amountCents' });
  const summary = {
    originalCents: 50_000,
    grossPaidCents: 20_000,
    reversedCents: 0,
    netPaidCents: 20_000,
    pendingCents: 30_000,
    paidPercentage: 40,
    isPaid: false,
  };
  const remainingCents =
    amountCents === null ? null : calculateRemainingAfterPayment(summary, amountCents);

  return (
    <>
      <PaymentForm
        control={control}
        errors={errors}
        onPayFull={() => setValue('amountCents', 30_000)}
        pendingCents={30_000}
        remainingCents={remainingCents}
      />
      <Button label="Confirmar" onPress={() => void handleSubmit(onSubmit)()} />
    </>
  );
}

describe('PaymentForm', () => {
  it('offers only cash and Pix without a preselection and requires one method', async () => {
    const onSubmit = jest.fn();
    const user = userEvent.setup();
    await renderWithTheme(<Harness onSubmit={onSubmit} />);

    expect(screen.getByText('R$ 300,00')).toBeOnTheScreen();
    expect(screen.queryByLabelText('Data do pagamento *')).not.toBeOnTheScreen();
    expect(screen.queryByText('Use o formato DD/MM/AAAA.')).not.toBeOnTheScreen();
    expect(screen.getByRole('radio', { name: 'Dinheiro' })).toHaveProp(
      'accessibilityState',
      expect.objectContaining({ checked: false }),
    );
    expect(screen.getByRole('radio', { name: 'Pix' })).toHaveProp(
      'accessibilityState',
      expect.objectContaining({ checked: false }),
    );
    expect(screen.queryByText('Cartão de débito')).not.toBeOnTheScreen();
    expect(screen.queryByText('Cartão de crédito')).not.toBeOnTheScreen();
    expect(screen.queryByText('Transferência bancária')).not.toBeOnTheScreen();
    expect(screen.queryByText('Outro')).not.toBeOnTheScreen();

    fireEvent.changeText(screen.getByLabelText('Valor do pagamento *'), 'R$ 200,00');
    await waitFor(() => expect(screen.getByText('R$ 100,00')).toBeOnTheScreen());

    await user.press(screen.getByRole('button', { name: 'Pagar valor total' }));
    await waitFor(() =>
      expect(screen.getByLabelText('Valor do pagamento *')).toHaveProp('value', 'R$ 300,00'),
    );
    expect(screen.getByText('R$ 0,00')).toBeOnTheScreen();
    await user.press(screen.getByRole('button', { name: 'Confirmar' }));
    await waitFor(() =>
      expect(screen.getByText('Selecione o método de pagamento.')).toBeOnTheScreen(),
    );
    expect(onSubmit).not.toHaveBeenCalled();

    await user.press(screen.getByRole('radio', { name: 'Pix' }));
    expect(screen.getByRole('radio', { name: 'Dinheiro' })).toHaveProp(
      'accessibilityState',
      expect.objectContaining({ checked: false }),
    );
    expect(screen.getByRole('radio', { name: 'Pix' })).toHaveProp(
      'accessibilityState',
      expect.objectContaining({ checked: true }),
    );
    expect(screen.getByRole('radio', { name: 'Pix' })).toHaveStyle({
      backgroundColor: '#E7F1EB',
      borderColor: '#184D37',
      borderRadius: 12,
    });

    await user.press(screen.getByRole('button', { name: 'Confirmar' }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        amountCents: 30_000,
        paymentMethod: 'pix',
      }),
      undefined,
    );
  });
});
