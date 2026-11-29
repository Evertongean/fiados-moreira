import { zodResolver } from '@hookform/resolvers/zod';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ChevronRight, ReceiptText } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Alert as NativeAlert, BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';

import { RouteState } from '@/components/layouts/RouteState';
import { Alert, Button, EmptyState, Header, LoadingState, Screen, useToast } from '@/components/ui';
import { calculateRemainingAfterPayment } from '@/features/debts/domain/finance';
import type { DebtOverview } from '@/features/debts/domain/debtTypes';
import { PaymentConfirmationDialog } from '@/features/payments/components/PaymentConfirmationDialog';
import { PaymentForm } from '@/features/payments/components/PaymentForm';
import {
  paymentFormSchema,
  type PaymentFormOutput,
  type PaymentFormValues,
} from '@/features/payments/domain/paymentSchemas';
import { useDatabase } from '@/hooks/useDatabase';
import { usePaymentDraftStore } from '@/stores/paymentDraftStore';
import { nowIso } from '@/utils/date';
import { getRouteId } from '@/utils/routes';
import { createUuid } from '@/utils/uuid';

function friendlyError(error: unknown): string {
  const code = typeof error === 'object' && error && 'code' in error ? String(error.code) : '';
  if (code === 'PAYMENT_EXCEEDS_BALANCE') return 'O valor supera o saldo pendente atualizado.';
  if (code === 'DEBT_ALREADY_PAID') return 'Este fiado já está quitado.';
  if (code === 'DEBT_CANCELED') return 'Fiados cancelados não podem receber pagamentos.';
  if (code === 'IDEMPOTENCY_CONFLICT') return 'Esta tentativa já foi concluída com outros dados.';
  return 'Não foi possível registrar o pagamento. Tente novamente.';
}

export function PaymentFormScreen() {
  const { id } = useLocalSearchParams<{ id?: string | string[] }>();
  const debtId = getRouteId(id);
  if (!debtId) {
    return (
      <RouteState
        description="Não foi possível identificar o fiado."
        kind="invalid"
        title="Fiado inválido"
      />
    );
  }
  return <PaymentFormContent debtId={debtId} />;
}

function PaymentFormContent({ debtId }: { debtId: string }) {
  const router = useRouter();
  const { showToast } = useToast();
  const { workspace, repositories, services } = useDatabase();
  const [operationId] = useState(createUuid);
  const [debt, setDebt] = useState<DebtOverview | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'missing' | 'error'>('loading');
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [isSaving, setIsSaving] = useState(false);
  const [isPreparingPix, setIsPreparingPix] = useState(false);
  const [confirmation, setConfirmation] = useState<PaymentFormOutput | null>(null);
  const paidAt = useRef<string | null>(null);
  const setPixDraft = usePaymentDraftStore((state) => state.setPix);
  const resetPaymentDraft = usePaymentDraftStore((state) => state.reset);
  const {
    control,
    handleSubmit,
    setError,
    setValue,
    formState: { errors, isDirty },
  } = useForm<PaymentFormValues, unknown, PaymentFormOutput>({
    defaultValues: {
      amountCents: null,
      notes: '',
    },
    mode: 'onBlur',
    resolver: zodResolver(paymentFormSchema),
  });
  const amountCents = useWatch({ control, name: 'amountCents' });
  const paymentMethod = useWatch({ control, name: 'paymentMethod' });
  const formDisabled = isSaving || isPreparingPix;
  const leave = () => {
    if (router.canGoBack()) router.back();
    else router.replace({ pathname: '/debts/[id]', params: { id: debtId } });
  };
  const requestLeave = () => {
    if (formDisabled) return;
    if (!isDirty) return leave();
    NativeAlert.alert('Descartar pagamento?', 'Os dados informados ainda não foram confirmados.', [
      { text: 'Continuar editando', style: 'cancel' },
      { text: 'Descartar', style: 'destructive', onPress: leave },
    ]);
  };

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      requestLeave();
      return true;
    });
    return () => subscription.remove();
  });

  useEffect(() => {
    let active = true;
    void repositories.debts
      .findOverview(workspace.id, debtId, workspace.timezone)
      .then((record) => {
        if (!active) return;
        if (!record) {
          setStatus('missing');
          return;
        }
        setDebt(record);
        setStatus('ready');
      })
      .catch(() => active && setStatus('error'));
    return () => {
      active = false;
    };
  }, [debtId, loadAttempt, repositories.debts, workspace.id, workspace.timezone]);

  const remainingCents = useMemo(() => {
    if (!debt || amountCents === null) return null;
    try {
      return calculateRemainingAfterPayment(debt.summary, amountCents);
    } catch {
      return null;
    }
  }, [amountCents, debt]);

  const prepareConfirmation = handleSubmit(async (values) => {
    if (!debt) return;
    try {
      calculateRemainingAfterPayment(debt.summary, values.amountCents);
      if (values.paymentMethod === 'pix') {
        setIsPreparingPix(true);
        try {
          const pixKey = await services.pixSettings.getKey(workspace.id);
          if (!pixKey) {
            NativeAlert.alert(
              'Chave Pix não cadastrada',
              'Cadastre a chave Pix do recebedor em Ajustes → Pix antes de continuar.',
              [
                { text: 'Cancelar', style: 'cancel' },
                {
                  text: 'Ir para ajustes',
                  onPress: () => router.push('/settings/pix' as never),
                },
              ],
            );
            return;
          }
          setPixDraft({
            debtId,
            operationId,
            amountCents: values.amountCents,
            notes: values.notes,
          });
          router.push({ pathname: '/debts/[id]/payment/pix', params: { id: debtId } } as never);
        } catch {
          showToast({ title: 'Não foi possível consultar a chave Pix local.', variant: 'error' });
        } finally {
          setIsPreparingPix(false);
        }
        return;
      }
      resetPaymentDraft();
      setConfirmation(values);
    } catch {
      setError('amountCents', { message: 'O valor não pode superar o saldo pendente.' });
    }
  });

  const confirmPayment = async () => {
    if (!confirmation || isSaving) return;
    const confirmedAt = paidAt.current ?? nowIso();
    paidAt.current = confirmedAt;
    setIsSaving(true);
    try {
      const payment = await services.payments.register(workspace.id, {
        operationId,
        debtId,
        amountCents: confirmation.amountCents,
        paymentMethod: confirmation.paymentMethod,
        paidAt: confirmedAt,
        notes: confirmation.notes,
      });
      setConfirmation(null);
      showToast({ title: 'Pagamento registrado com sucesso!', variant: 'success' });
      router.replace({ pathname: '/payments/[id]', params: { id: payment.id } });
    } catch (error) {
      setConfirmation(null);
      const code = typeof error === 'object' && error && 'code' in error ? String(error.code) : '';
      if (
        code === 'PAYMENT_EXCEEDS_BALANCE' ||
        code === 'DEBT_ALREADY_PAID' ||
        code === 'DEBT_CANCELED'
      ) {
        try {
          const current = await repositories.debts.findOverview(
            workspace.id,
            debtId,
            workspace.timezone,
          );
          if (current) {
            setDebt(current);
            if (confirmation.amountCents > current.summary.pendingCents) {
              setValue('amountCents', null, { shouldDirty: true });
            }
          }
        } catch {
          // A mensagem da falha transacional original continua sendo a mais útil para o usuário.
        }
      }
      showToast({ title: friendlyError(error), variant: 'error' });
    } finally {
      setIsSaving(false);
    }
  };

  if (status === 'loading') {
    return (
      <Screen>
        <LoadingState fullScreen label="Carregando pagamento…" />
      </Screen>
    );
  }
  if (status === 'missing') {
    return (
      <RouteState
        description="Este fiado não existe ou pertence a outro workspace."
        headerTitle="Pagamento"
        kind="notFound"
        title="Fiado não encontrado"
      />
    );
  }
  if (status === 'error' || !debt) {
    return (
      <Screen contentContainerStyle={styles.page}>
        <Header
          onBack={() => (router.canGoBack() ? router.back() : router.replace('/debts'))}
          title="Registrar pagamento"
        />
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
          title="Não foi possível carregar o pagamento."
        />
      </Screen>
    );
  }

  const unavailable = debt.status.financialStatus === 'canceled' || debt.summary.isPaid;
  if (unavailable) {
    return (
      <Screen contentContainerStyle={styles.page}>
        <Header
          onBack={() => (router.canGoBack() ? router.back() : router.replace('/debts'))}
          title="Registrar pagamento"
        />
        <EmptyState
          action={{
            label: 'Voltar ao fiado',
            onPress: () => router.replace({ pathname: '/debts/[id]', params: { id: debt.id } }),
          }}
          description={
            debt.summary.isPaid
              ? 'O saldo deste fiado já foi totalmente quitado.'
              : 'Fiados cancelados não podem receber pagamentos.'
          }
          icon={ReceiptText}
          title="Pagamento indisponível"
        />
      </Screen>
    );
  }

  const confirmedRemaining = confirmation
    ? calculateRemainingAfterPayment(debt.summary, confirmation.amountCents)
    : null;
  const canReview =
    remainingCents !== null && (paymentMethod === 'cash' || paymentMethod === 'pix');

  return (
    <Screen contentContainerStyle={styles.page} keyboardAware scroll>
      <Header onBack={requestLeave} subtitle={debt.description} title="Registrar pagamento" />
      <Alert
        description="O saldo é validado novamente dentro da transação antes da confirmação."
        title={`Cliente: ${debt.customerName}`}
        variant="info"
      />
      <PaymentForm
        control={control}
        disabled={formDisabled}
        errors={errors}
        onPayFull={() => setValue('amountCents', debt.summary.pendingCents, { shouldDirty: true })}
        pendingCents={debt.summary.pendingCents}
        remainingCents={remainingCents}
      />
      <View style={styles.actions}>
        <Pressable
          accessibilityLabel="Revisar pagamento"
          accessibilityRole="button"
          accessibilityState={{ busy: isPreparingPix, disabled: !canReview || formDisabled }}
          disabled={!canReview || formDisabled}
          onPress={() => void prepareConfirmation()}
          style={styles.reviewButton}
        >
          <View style={styles.reviewButtonContent}>
            <Text style={styles.reviewButtonLabel}>
              {isPreparingPix ? 'Preparando Pix…' : 'Revisar pagamento'}
            </Text>
            {!isPreparingPix ? <ChevronRight color="#FFFFFF" size={18} strokeWidth={2.2} /> : null}
          </View>
        </Pressable>
        <Button
          disabled={formDisabled}
          fullWidth
          label="Cancelar"
          onPress={requestLeave}
          variant="outline"
        />
      </View>
      {confirmation ? (
        <PaymentConfirmationDialog
          amountCents={confirmation.amountCents}
          loading={isSaving}
          onCancel={() => setConfirmation(null)}
          onConfirm={() => void confirmPayment()}
          paymentMethod={confirmation.paymentMethod}
          remainingCents={confirmedRemaining ?? 0}
          visible
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { gap: 20, paddingBottom: 40 },
  actions: { gap: 12 },
  reviewButton: {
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
  reviewButtonContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  reviewButtonLabel: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
  },
});
