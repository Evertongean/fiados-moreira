import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'expo-router';
import { ReceiptText, Save } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import {
  ActivityIndicator,
  Alert as NativeAlert,
  BackHandler,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { RouteState } from '@/components/layouts/RouteState';
import { Button, EmptyState, Header, LoadingState, Screen, useToast } from '@/components/ui';
import type { CustomerRow } from '@/database/schema';
import { DebtCustomerSelection } from '@/features/debts/components/DebtCustomerSelection';
import { DebtForm } from '@/features/debts/components/DebtForm';
import {
  debtFormSchema,
  type CreateDebtInput,
  type CreateDebtWithoutCustomerInput,
  type DebtFormOutput,
  type DebtFormValues,
} from '@/features/debts/domain/debtSchemas';
import {
  calculateSuggestedDueDate,
  formatCivilDate,
  parseCivilDate,
} from '@/features/debts/domain/debtUtils';
import { useDatabase } from '@/hooks/useDatabase';
import { useNewDebtDraftStore } from '@/stores/newDebtDraftStore';
import { getCivilDate } from '@/utils/date';
import { formatBrazilianPhone } from '@/utils/phone';
import { createUuid } from '@/utils/uuid';

export interface DebtFormScreenProps {
  mode: 'create' | 'edit';
  debtId?: string;
  initialCustomerId?: string;
}

type CreateStep = 'selectCustomer' | 'debt';
type CustomerSource = 'existing' | 'new' | null;

function friendlyError(error: unknown): string {
  const code = typeof error === 'object' && error && 'code' in error ? String(error.code) : '';
  if (code === 'CUSTOMER_ARCHIVED') return 'Restaure o cliente antes de registrar um fiado.';
  if (code === 'CUSTOMER_VALIDATION_ERROR') return 'Revise os dados do cliente.';
  if (code === 'INVALID_AMOUNT') return 'O valor não pode ser menor que o total já pago.';
  if (code === 'DEBT_CANCELED') return 'Fiados cancelados não podem ser editados.';
  if (code === 'IDEMPOTENCY_CONFLICT') return 'Esta tentativa já foi concluída com outros dados.';
  return 'Não foi possível salvar o fiado. Tente novamente.';
}

export function DebtFormScreen({ mode, debtId, initialCustomerId }: DebtFormScreenProps) {
  const router = useRouter();
  const { showToast } = useToast();
  const { workspace, repositories, services } = useDatabase();
  const [operationId] = useState(createUuid);
  const [newCustomerId] = useState(createUuid);
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'missing' | 'error'>('loading');
  const [isSaving, setIsSaving] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const isEdit = mode === 'edit';
  const [createStep, setCreateStep] = useState<CreateStep>(
    isEdit || initialCustomerId ? 'debt' : 'selectCustomer',
  );
  const [customerSource, setCustomerSource] = useState<CustomerSource>(
    initialCustomerId ? 'existing' : null,
  );
  const handledCustomerCompletion = useRef(0);
  const dueDateCustomized = useRef(isEdit);
  const newCustomerDraft = useNewDebtDraftStore((state) => state.customer);
  const customerCompletionVersion = useNewDebtDraftStore(
    (state) => state.customerCompletionVersion,
  );
  const resetNewDebtDraft = useNewDebtDraftStore((state) => state.reset);
  const [{ dueDate: initialDueDate, serviceDate: initialServiceDate }] = useState(() => {
    const serviceDate = formatCivilDate(getCivilDate(new Date(), workspace.timezone)) ?? '';
    return { serviceDate, dueDate: calculateSuggestedDueDate(serviceDate) ?? '' };
  });
  const {
    control,
    handleSubmit,
    reset,
    setValue,
    formState: { errors, isDirty },
  } = useForm<DebtFormValues, unknown, DebtFormOutput>({
    defaultValues: {
      customerId: '',
      customer: { name: '', phone: '', address: '' },
      description: '',
      totalCents: null,
      serviceDate: initialServiceDate,
      dueDate: isEdit ? '' : initialDueDate,
      notes: '',
    },
    mode: 'onBlur',
    resolver: zodResolver(debtFormSchema),
  });
  const leave = () => {
    if (!isEdit) resetNewDebtDraft();
    if (router.canGoBack()) router.back();
    else router.replace('/debts');
  };
  const requestLeave = () => {
    if (!isDirty || isSaving) return leave();
    NativeAlert.alert('Descartar alterações?', 'Os dados do fiado ainda não foram salvos.', [
      { text: 'Continuar editando', style: 'cancel' },
      { text: 'Descartar', style: 'destructive', onPress: leave },
    ]);
  };

  const serviceDate = useWatch({ control, name: 'serviceDate' });
  const returnToCustomerSelection = () => setCreateStep('selectCustomer');
  const handleDueDateChange = () => {
    dueDateCustomized.current = true;
  };

  useEffect(() => {
    if (dueDateCustomized.current) return;
    const suggestedDueDate = calculateSuggestedDueDate(serviceDate);
    if (!suggestedDueDate && serviceDate.trim()) return;
    setValue('dueDate', suggestedDueDate ?? '', {
      shouldDirty: true,
      shouldValidate: true,
    });
  }, [serviceDate, setValue]);
  const handleBack = () => {
    if (!isEdit && createStep === 'debt' && !initialCustomerId) {
      returnToCustomerSelection();
      return;
    }
    requestLeave();
  };

  useEffect(() => {
    if (!isEdit) resetNewDebtDraft();
  }, [isEdit, resetNewDebtDraft]);

  useEffect(() => {
    if (isEdit || !customerCompletionVersion) return;
    if (handledCustomerCompletion.current === customerCompletionVersion) return;
    handledCustomerCompletion.current = customerCompletionVersion;
    setValue('customerId', '', { shouldDirty: true, shouldValidate: true });
    setValue('customer', newCustomerDraft, { shouldDirty: true, shouldValidate: true });
    setCustomerSource('new');
    setCreateStep('debt');
  }, [customerCompletionVersion, isEdit, newCustomerDraft, setValue]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      handleBack();
      return true;
    });
    return () => subscription.remove();
  });

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        if (isEdit) {
          if (!debtId) {
            if (active) setStatus('missing');
            return;
          }
          const debt = await repositories.debts.findById(workspace.id, debtId);
          if (!debt) {
            if (active) setStatus('missing');
            return;
          }
          const owner = await repositories.customers.findById(workspace.id, debt.customerId);
          if (!owner) {
            if (active) setStatus('error');
            return;
          }
          if (!active) return;
          setCustomers([owner]);
          setCustomerSource('existing');
          dueDateCustomized.current = true;
          reset({
            customerId: owner.id,
            customer: {
              name: owner.name,
              phone: owner.whatsapp ?? owner.phone ?? '',
              address: owner.address ?? '',
            },
            description: debt.description,
            totalCents: debt.totalCents,
            serviceDate: formatCivilDate(debt.serviceDate) ?? '',
            dueDate: formatCivilDate(debt.dueDate) ?? '',
            notes: debt.notes ?? '',
          });
          setStatus('ready');
          return;
        }
        const activeCustomers = await repositories.customers.list(workspace.id, {
          status: 'active',
          sort: 'name_asc',
        });
        if (!active) return;
        setCustomers(activeCustomers);
        dueDateCustomized.current = false;
        const preferredCustomer = activeCustomers.find((item) => item.id === initialCustomerId);
        const preferred = preferredCustomer?.id ?? '';
        setCustomerSource(preferred ? 'existing' : null);
        setCreateStep(preferred ? 'debt' : 'selectCustomer');
        reset({
          customerId: preferred ?? '',
          customer: preferredCustomer
            ? {
                name: preferredCustomer.name,
                phone: preferredCustomer.whatsapp ?? preferredCustomer.phone ?? '',
                address: preferredCustomer.address ?? '',
              }
            : { name: '', phone: '', address: '' },
          description: '',
          totalCents: null,
          serviceDate: initialServiceDate,
          dueDate: initialDueDate,
          notes: '',
        });
        setStatus('ready');
      } catch {
        if (active) setStatus('error');
      }
    })();
    return () => {
      active = false;
    };
  }, [
    debtId,
    initialCustomerId,
    isEdit,
    initialDueDate,
    initialServiceDate,
    loadAttempt,
    repositories.customers,
    repositories.debts,
    reset,
    workspace.id,
    workspace.timezone,
  ]);

  const selectCustomer = (customer: CustomerRow) => {
    setValue('customerId', customer.id, { shouldDirty: true, shouldValidate: true });
    setValue(
      'customer',
      {
        name: customer.name,
        phone: formatBrazilianPhone(customer.whatsapp ?? customer.phone) ?? '',
        address: customer.address ?? '',
      },
      { shouldDirty: true, shouldValidate: true },
    );
    setCustomerSource('existing');
    setCreateStep('debt');
  };

  const submit = handleSubmit(async (values) => {
    const serviceDate = parseCivilDate(values.serviceDate);
    const dueDate = values.dueDate.trim() ? parseCivilDate(values.dueDate) : null;
    if (!serviceDate || (values.dueDate.trim() && !dueDate) || values.totalCents === null) return;
    const debtInput: CreateDebtWithoutCustomerInput = {
      description: values.description,
      totalCents: values.totalCents,
      serviceDate,
      dueDate,
      notes: values.notes,
    };
    setIsSaving(true);
    try {
      const debt = isEdit
        ? await services.debts.update(
            workspace.id,
            debtId as string,
            {
              description: debtInput.description,
              totalCents: debtInput.totalCents,
              serviceDate: debtInput.serviceDate,
              dueDate: debtInput.dueDate,
              notes: debtInput.notes,
            },
            operationId,
          )
        : values.customerId
          ? await services.debts.create(
              workspace.id,
              { ...debtInput, customerId: values.customerId } satisfies CreateDebtInput,
              operationId,
            )
          : await services.debts.createWithNewCustomer(
              workspace.id,
              {
                name: values.customer.name,
                phone: values.customer.phone,
                whatsapp: values.customer.phone,
                address: values.customer.address,
                notes: null,
              },
              debtInput,
              newCustomerId,
              operationId,
            );
      if (!isEdit) resetNewDebtDraft();
      reset(values);
      showToast({
        title: isEdit ? 'Fiado atualizado com sucesso!' : 'Fiado cadastrado com sucesso!',
        variant: 'success',
      });
      router.replace({ pathname: '/debts/[id]', params: { id: debt.id } });
    } catch (error) {
      showToast({ title: friendlyError(error), variant: 'error' });
    } finally {
      setIsSaving(false);
    }
  });

  if (status === 'loading') {
    return (
      <Screen>
        <LoadingState fullScreen label="Carregando formulário do fiado…" />
      </Screen>
    );
  }
  if (status === 'missing') {
    return (
      <RouteState
        description="O fiado solicitado não existe neste workspace."
        headerTitle="Fiado"
        kind="notFound"
        title="Fiado não encontrado"
      />
    );
  }
  if (status === 'error') {
    return (
      <Screen contentContainerStyle={styles.page}>
        <Header onBack={handleBack} title={isEdit ? 'Editar fiado' : 'Novo fiado'} />
        <EmptyState
          action={{
            label: 'Tentar novamente',
            onPress: () => {
              setStatus('loading');
              setLoadAttempt((value) => value + 1);
            },
          }}
          description="Não foi possível consultar os dados locais."
          icon={ReceiptText}
          title="Não foi possível carregar o formulário."
        />
      </Screen>
    );
  }

  if (!isEdit && createStep === 'selectCustomer') {
    return (
      <Screen contentContainerStyle={styles.page} keyboardAware scroll>
        <Header
          onBack={requestLeave}
          subtitle="Selecione um cliente para registrar o fiado."
          title="Novo fiado"
        />
        <DebtCustomerSelection
          customers={customers}
          onCreateCustomer={() => router.push('/debts/new-customer')}
          onSelectCustomer={selectCustomer}
        />
      </Screen>
    );
  }

  return (
    <Screen contentContainerStyle={styles.page} keyboardAware scroll>
      <Header
        onBack={handleBack}
        subtitle={
          isEdit
            ? 'Valores são salvos em centavos e a operação é auditada localmente.'
            : 'Confira o cliente e preencha os dados do fiado.'
        }
        title={isEdit ? 'Editar fiado' : 'Novo fiado'}
      />
      <DebtForm
        control={control}
        customerLocked={isEdit || Boolean(initialCustomerId)}
        customers={customers}
        disabled={isSaving}
        errors={errors}
        onDueDateChange={handleDueDateChange}
        onChangeCustomer={
          !isEdit && !initialCustomerId && customerSource ? returnToCustomerSelection : undefined
        }
      />
      <View style={styles.actions}>
        <Pressable
          accessibilityLabel={isEdit ? 'Salvar alterações' : 'Salvar fiado'}
          accessibilityRole="button"
          accessibilityState={{ busy: isSaving, disabled: isSaving }}
          disabled={isSaving}
          onPress={() => void submit()}
          style={styles.saveButton}
        >
          {isSaving ? (
            <ActivityIndicator color="#FFFFFF" size="small" />
          ) : (
            <View style={styles.saveButtonContent}>
              <Save color="#FFFFFF" size={20} strokeWidth={2.2} />
              <Text style={styles.saveButtonLabel}>
                {isEdit ? 'Salvar alterações' : 'Salvar fiado'}
              </Text>
            </View>
          )}
        </Pressable>
        <Button
          disabled={isSaving}
          fullWidth
          label="Cancelar"
          onPress={requestLeave}
          size="lg"
          variant="outline"
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { gap: 20, paddingBottom: 40 },
  actions: { gap: 12 },
  saveButton: {
    minHeight: 56,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: '#245640',
    opacity: 1,
  },
  saveButtonContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  saveButtonLabel: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
  },
});
