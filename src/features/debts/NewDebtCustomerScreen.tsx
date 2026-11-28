import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { useEffect } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';

import { Header, Screen } from '@/components/ui';
import { DebtCustomerFields } from '@/features/debts/components/DebtCustomerFields';
import {
  debtCustomerFormSchema,
  type DebtCustomerFormValues,
} from '@/features/debts/domain/debtSchemas';
import { useNewDebtDraftStore } from '@/stores/newDebtDraftStore';

export function NewDebtCustomerScreen() {
  const router = useRouter();
  const customerDraft = useNewDebtDraftStore((state) => state.customer);
  const setCustomerDraft = useNewDebtDraftStore((state) => state.setCustomerDraft);
  const completeCustomerDraft = useNewDebtDraftStore((state) => state.completeCustomerDraft);
  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<DebtCustomerFormValues>({
    defaultValues: customerDraft,
    mode: 'onBlur',
    resolver: zodResolver(debtCustomerFormSchema),
  });
  const customer = useWatch({ control });

  const returnToDebtFlow = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/debts/new');
  };

  useEffect(() => {
    setCustomerDraft({
      name: customer.name ?? '',
      phone: customer.phone ?? '',
      address: customer.address ?? '',
    });
  }, [customer.address, customer.name, customer.phone, setCustomerDraft]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      returnToDebtFlow();
      return true;
    });
    return () => subscription.remove();
  });

  const continueToDebt = handleSubmit((values) => {
    completeCustomerDraft(values);
    returnToDebtFlow();
  });

  return (
    <Screen contentContainerStyle={styles.page} keyboardAware scroll>
      <Header
        onBack={returnToDebtFlow}
        subtitle="Preencha as informações do cliente."
        title="Novo cliente"
      />
      <DebtCustomerFields control={control} errors={errors} />
      <View style={styles.actions}>
        <Pressable
          accessibilityLabel="Continuar"
          accessibilityRole="button"
          onPress={() => void continueToDebt()}
          style={styles.continueButton}
        >
          <Text style={styles.continueButtonLabel}>Continuar</Text>
          <ChevronRight color="#FFFFFF" size={18} strokeWidth={2.2} />
        </Pressable>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { gap: 20, paddingBottom: 40 },
  actions: { paddingTop: 4 },
  continueButton: {
    minHeight: 56,
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: '#245640',
    opacity: 1,
  },
  continueButtonLabel: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
  },
});
