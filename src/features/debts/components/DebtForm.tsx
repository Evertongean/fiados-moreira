import type { CustomerRow } from '@/database/schema';
import type { Control, FieldErrors } from 'react-hook-form';
import { Controller, useWatch } from 'react-hook-form';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Card, CurrencyInput, Input, TextArea } from '@/components/ui';
import type { DebtFormValues } from '@/features/debts/domain/debtSchemas';
import { maskCivilDateInput } from '@/features/debts/domain/debtUtils';
import { formatBrazilianPhone } from '@/utils/phone';

export interface DebtFormProps {
  control: Control<DebtFormValues>;
  errors: FieldErrors<DebtFormValues>;
  customers: CustomerRow[];
  customerLocked?: boolean;
  disabled?: boolean;
  onChangeCustomer?: () => void;
  onDueDateChange?: (value: string) => void;
}

export function DebtForm({
  control,
  errors,
  customers,
  customerLocked = false,
  disabled = false,
  onChangeCustomer,
  onDueDateChange,
}: DebtFormProps) {
  const customerId = useWatch({ control, name: 'customerId' });
  const customerDraft = useWatch({ control, name: 'customer' });
  const selectedCustomer = customers.find((customer) => customer.id === customerId);
  const customerName = selectedCustomer?.name ?? customerDraft.name;
  const customerPhone = selectedCustomer
    ? formatBrazilianPhone(selectedCustomer.whatsapp ?? selectedCustomer.phone)
    : formatBrazilianPhone(customerDraft.phone);
  const customerAddress = selectedCustomer?.address ?? customerDraft.address;

  return (
    <View style={styles.form}>
      <View style={styles.section}>
        <AppText variant="h4">Dados do cliente</AppText>
        <View style={styles.field}>
          <AppText variant="label">
            {selectedCustomer ? 'Cliente selecionado' : 'Novo cliente'}
          </AppText>
          <Card variant="outlined">
            <View style={styles.selectedCustomer}>
              <View style={styles.selectedCustomerCopy}>
                <AppText weight="semibold">{customerName}</AppText>
                {customerPhone ? (
                  <AppText color="textSecondary" variant="bodySmall">
                    {customerPhone}
                  </AppText>
                ) : null}
                {customerAddress ? (
                  <AppText color="textMuted" variant="caption">
                    {customerAddress}
                  </AppText>
                ) : null}
                {customerLocked ? (
                  <AppText color="textMuted" variant="caption">
                    O cliente do fiado não pode ser alterado nesta tela.
                  </AppText>
                ) : null}
              </View>
              {!customerLocked && onChangeCustomer ? (
                <Button
                  disabled={disabled}
                  label="Trocar cliente"
                  onPress={onChangeCustomer}
                  size="sm"
                  variant="outline"
                />
              ) : null}
            </View>
          </Card>
        </View>
      </View>
      <View style={styles.section}>
        <AppText variant="h4">Dados do fiado</AppText>
        <Controller
          control={control}
          name="description"
          render={({ field }) => (
            <TextArea
              editable={!disabled}
              error={errors.description?.message}
              label="Descrição do serviço ou produto *"
              maxLength={500}
              onBlur={field.onBlur}
              onChangeText={field.onChange}
              placeholder="Descreva o serviço realizado ou produto vendido"
              value={field.value}
            />
          )}
        />
        <Controller
          control={control}
          name="totalCents"
          render={({ field }) => (
            <CurrencyInput
              editable={!disabled}
              error={errors.totalCents?.message}
              label="Valor total *"
              onBlur={field.onBlur}
              onChangeCents={field.onChange}
              valueCents={field.value}
            />
          )}
        />
        <Controller
          control={control}
          name="serviceDate"
          render={({ field }) => (
            <Input
              editable={!disabled}
              error={errors.serviceDate?.message}
              helpText="Use o formato DD/MM/AAAA."
              keyboardType="number-pad"
              label="Data do fiado *"
              maxLength={10}
              onBlur={field.onBlur}
              onChangeText={(value) => field.onChange(maskCivilDateInput(value))}
              placeholder="DD/MM/AAAA"
              value={field.value}
            />
          )}
        />
        <Controller
          control={control}
          name="dueDate"
          render={({ field }) => (
            <Input
              editable={!disabled}
              error={errors.dueDate?.message}
              helpText="Vencimento sugerido automaticamente. Você pode alterá-lo ou deixá-lo em branco."
              keyboardType="number-pad"
              label="Data de vencimento (opcional)"
              maxLength={10}
              onBlur={field.onBlur}
              onChangeText={(value) => {
                const masked = maskCivilDateInput(value);
                field.onChange(masked);
                onDueDateChange?.(masked);
              }}
              placeholder="DD/MM/AAAA"
              value={field.value}
            />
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
              placeholder="Informações úteis sobre o lançamento"
              value={field.value}
            />
          )}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: 18 },
  section: { gap: 14 },
  field: { gap: 6 },
  selectedCustomer: { gap: 12 },
  selectedCustomerCopy: { gap: 3 },
});
