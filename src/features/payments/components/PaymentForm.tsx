import { Banknote, CircleCheck, QrCode } from 'lucide-react-native';
import type { Control, FieldErrors } from 'react-hook-form';
import { Controller } from 'react-hook-form';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText, Button, CurrencyInput, TextArea } from '@/components/ui';
import type { PaymentFormValues } from '@/features/payments/domain/paymentSchemas';
import {
  NEW_PAYMENT_METHOD_OPTIONS,
  type NewPaymentMethod,
} from '@/features/payments/domain/paymentUtils';
import { useTheme } from '@/hooks/useTheme';
import { formatBRLCents } from '@/utils/currency';

const PAYMENT_METHOD_ICONS = {
  cash: Banknote,
  pix: QrCode,
} satisfies Record<NewPaymentMethod, typeof Banknote>;

export interface PaymentFormProps {
  control: Control<PaymentFormValues>;
  errors: FieldErrors<PaymentFormValues>;
  pendingCents: number;
  remainingCents: number | null;
  disabled?: boolean;
  onPayFull: () => void;
}

export function PaymentForm({
  control,
  errors,
  pendingCents,
  remainingCents,
  disabled = false,
  onPayFull,
}: PaymentFormProps) {
  const { tokens } = useTheme();

  return (
    <View style={styles.form}>
      <View style={styles.field}>
        <AppText variant="label">Saldo pendente atual</AppText>
        <AppText selectable variant="h3">
          {formatBRLCents(pendingCents)}
        </AppText>
      </View>
      <Controller
        control={control}
        name="amountCents"
        render={({ field }) => (
          <CurrencyInput
            editable={!disabled}
            error={errors.amountCents?.message}
            label="Valor do pagamento *"
            maxCents={pendingCents}
            onBlur={field.onBlur}
            onChangeCents={field.onChange}
            valueCents={field.value}
          />
        )}
      />
      <Button disabled={disabled} label="Pagar valor total" onPress={onPayFull} variant="outline" />
      <View accessibilityLiveRegion="polite" style={styles.preview}>
        <AppText color="textMuted" variant="caption">
          Saldo restante após a confirmação
        </AppText>
        <AppText weight="semibold">
          {remainingCents === null ? 'Informe um valor válido' : formatBRLCents(remainingCents)}
        </AppText>
      </View>
      <Controller
        control={control}
        name="paymentMethod"
        render={({ field }) => (
          <View style={styles.field}>
            <AppText variant="label">Método de pagamento *</AppText>
            <View accessibilityRole="radiogroup" style={styles.methodList}>
              {NEW_PAYMENT_METHOD_OPTIONS.map((option) => {
                const selected = field.value === option.value;
                const MethodIcon = PAYMENT_METHOD_ICONS[option.value];
                return (
                  <Pressable
                    accessibilityLabel={option.label}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: selected, disabled }}
                    disabled={disabled}
                    key={option.value}
                    onBlur={field.onBlur}
                    onPress={() => field.onChange(option.value)}
                    style={[
                      styles.methodCard,
                      {
                        backgroundColor: selected ? tokens.colors.secondary : tokens.colors.surface,
                        borderColor: selected ? tokens.colors.primary : tokens.colors.border,
                        borderRadius: tokens.radius.md,
                      },
                    ]}
                  >
                    <MethodIcon color={tokens.colors.primary} size={22} strokeWidth={2} />
                    <AppText style={styles.methodLabel} weight="medium">
                      {option.label}
                    </AppText>
                    <View style={styles.checkSlot}>
                      {selected ? (
                        <CircleCheck color={tokens.colors.primary} size={22} strokeWidth={2.2} />
                      ) : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>
            {errors.paymentMethod?.message ? (
              <AppText color="destructive" variant="caption">
                {errors.paymentMethod.message}
              </AppText>
            ) : null}
          </View>
        )}
      />
      <Controller
        control={control}
        name="notes"
        render={({ field }) => (
          <TextArea
            editable={!disabled}
            error={errors.notes?.message}
            label="Observações (opcional)"
            maxLength={1000}
            onBlur={field.onBlur}
            onChangeText={field.onChange}
            placeholder="Informações úteis sobre o pagamento"
            value={field.value}
          />
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: 18 },
  field: { gap: 6 },
  preview: { gap: 3 },
  methodList: { gap: 8 },
  methodCard: {
    minHeight: 56,
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderWidth: 1,
  },
  methodLabel: { flex: 1 },
  checkSlot: { width: 22, height: 22, alignItems: 'center', justifyContent: 'center' },
});
