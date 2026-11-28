import type { Control, FieldErrors } from 'react-hook-form';
import { Controller } from 'react-hook-form';
import { StyleSheet, View } from 'react-native';

import { Input } from '@/components/ui';
import type { DebtCustomerFormValues } from '@/features/debts/domain/debtSchemas';

interface DebtCustomerFieldsProps {
  control: Control<DebtCustomerFormValues>;
  errors: FieldErrors<DebtCustomerFormValues>;
  disabled?: boolean;
}

export function DebtCustomerFields({ control, errors, disabled = false }: DebtCustomerFieldsProps) {
  return (
    <View style={styles.fields}>
      <Controller
        control={control}
        name="name"
        render={({ field }) => (
          <Input
            autoCapitalize="words"
            autoComplete="name"
            editable={!disabled}
            error={errors.name?.message}
            label="Nome completo *"
            onBlur={field.onBlur}
            onChangeText={field.onChange}
            placeholder="Digite o nome do cliente"
            returnKeyType="next"
            value={field.value}
          />
        )}
      />
      <Controller
        control={control}
        name="phone"
        render={({ field }) => (
          <Input
            autoComplete="tel"
            editable={!disabled}
            error={errors.phone?.message}
            keyboardType="phone-pad"
            label="Telefone/WhatsApp (opcional)"
            onBlur={field.onBlur}
            onChangeText={field.onChange}
            placeholder="(84) 99999-9999"
            returnKeyType="next"
            value={field.value}
          />
        )}
      />
      <Controller
        control={control}
        name="address"
        render={({ field }) => (
          <Input
            editable={!disabled}
            error={errors.address?.message}
            label="Endereço (opcional)"
            maxLength={300}
            onBlur={field.onBlur}
            onChangeText={field.onChange}
            placeholder="Rua, número e bairro"
            returnKeyType="done"
            value={field.value}
          />
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({ fields: { gap: 16 } });
