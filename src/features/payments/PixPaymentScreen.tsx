import * as Clipboard from 'expo-clipboard';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Check, Copy, QrCode } from 'lucide-react-native';
import { useCallback, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import { RouteState } from '@/components/layouts/RouteState';
import { Header } from '@/components/ui/Header';
import { AppText, Button, Card, EmptyState, LoadingState, Screen, useToast } from '@/components/ui';
import { calculateRemainingAfterPayment } from '@/features/debts/domain/finance';
import type { DebtOverview } from '@/features/debts/domain/debtTypes';
import { PaymentConfirmationDialog } from '@/features/payments/components/PaymentConfirmationDialog';
import { buildPixPayload } from '@/features/payments/domain/pix';
import { useDatabase } from '@/hooks/useDatabase';
import { usePaymentDraftStore } from '@/stores/paymentDraftStore';
import { formatBRLCents } from '@/utils/currency';
import { nowIso } from '@/utils/date';
import { getRouteId } from '@/utils/routes';

function paymentError(error: unknown): string {
  const code = typeof error === 'object' && error && 'code' in error ? String(error.code) : '';
  if (code === 'PAYMENT_EXCEEDS_BALANCE')
    return 'O saldo mudou e o valor do Pix não é mais válido.';
  if (code === 'DEBT_ALREADY_PAID') return 'Este fiado já foi quitado.';
  if (code === 'DEBT_CANCELED') return 'Este fiado foi cancelado.';
  if (code === 'IDEMPOTENCY_CONFLICT') return 'Esta tentativa já foi concluída com outros dados.';
  return 'Não foi possível registrar o pagamento. Tente novamente.';
}

export function PixPaymentScreen() {
  const { id } = useLocalSearchParams<{ id?: string | string[] }>();
  const debtId = getRouteId(id);
  if (!debtId) {
    return (
      <RouteState
        description="Não foi possível identificar o fiado desta cobrança Pix."
        kind="invalid"
        title="Cobrança Pix inválida"
      />
    );
  }
  return <PixPaymentContent debtId={debtId} />;
}

function PixPaymentContent({ debtId }: { debtId: string }) {
  const router = useRouter();
  const { showToast } = useToast();
  const { workspace, repositories, services } = useDatabase();
  const draft = usePaymentDraftStore((state) => state.pix);
  const resetDraft = usePaymentDraftStore((state) => state.reset);
  const [debt, setDebt] = useState<DebtOverview | null>(null);
  const [pixKey, setPixKey] = useState<string | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [errorMessage, setErrorMessage] = useState('');
  const [confirmationOpen, setConfirmationOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const paidAt = useRef<string | null>(null);

  const load = useCallback(async () => {
    if (!draft || draft.debtId !== debtId) {
      setErrorMessage('Reinicie o pagamento para gerar uma nova cobrança Pix.');
      setStatus('error');
      return;
    }
    setStatus('loading');
    try {
      const [record, key] = await Promise.all([
        repositories.debts.findOverview(workspace.id, debtId, workspace.timezone),
        services.pixSettings.getKey(workspace.id),
      ]);
      if (!record) {
        setErrorMessage('O fiado não foi encontrado.');
        setStatus('error');
        return;
      }
      if (!key) {
        setDebt(record);
        setPixKey(null);
        setErrorMessage('Cadastre a chave Pix do recebedor em Ajustes → Pix.');
        setStatus('error');
        return;
      }
      calculateRemainingAfterPayment(record.summary, draft.amountCents);
      setDebt(record);
      setPixKey(key);
      setErrorMessage('');
      setStatus('ready');
    } catch {
      setErrorMessage('Não foi possível preparar esta cobrança Pix com os dados locais.');
      setStatus('error');
    }
  }, [debtId, draft, repositories.debts, services.pixSettings, workspace.id, workspace.timezone]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const remainingCents = useMemo(() => {
    if (!debt || !draft) return null;
    try {
      return calculateRemainingAfterPayment(debt.summary, draft.amountCents);
    } catch {
      return null;
    }
  }, [debt, draft]);

  const pixPayload = useMemo(() => {
    if (!debt || !draft || !pixKey) return null;
    const city = workspace.timezone.split('/').at(-1)?.replace(/_/g, ' ') ?? 'FORTALEZA';
    return buildPixPayload({
      key: pixKey,
      amountCents: draft.amountCents,
      receiverName: workspace.name,
      receiverCity: city,
    });
  }, [debt, draft, pixKey, workspace.name, workspace.timezone]);

  const copyPayload = async () => {
    if (!pixPayload) return;
    try {
      await Clipboard.setStringAsync(pixPayload);
      showToast({ title: 'Código Pix copiado.', variant: 'success' });
    } catch {
      showToast({ title: 'Não foi possível copiar o código Pix.', variant: 'error' });
    }
  };

  const confirmPayment = async () => {
    if (!debt || !draft || remainingCents === null || isSaving) return;
    const confirmedAt = paidAt.current ?? nowIso();
    paidAt.current = confirmedAt;
    setIsSaving(true);
    try {
      const payment = await services.payments.register(workspace.id, {
        operationId: draft.operationId,
        debtId,
        amountCents: draft.amountCents,
        paymentMethod: 'pix',
        paidAt: confirmedAt,
        notes: draft.notes,
      });
      setConfirmationOpen(false);
      resetDraft();
      showToast({ title: 'Pagamento Pix registrado com sucesso!', variant: 'success' });
      router.replace({ pathname: '/payments/[id]', params: { id: payment.id } });
    } catch (error) {
      setConfirmationOpen(false);
      showToast({ title: paymentError(error), variant: 'error' });
      await load();
    } finally {
      setIsSaving(false);
    }
  };

  if (status === 'loading') {
    return (
      <Screen>
        <LoadingState fullScreen label="Gerando cobrança Pix…" />
      </Screen>
    );
  }

  if (status === 'error' || !debt || !draft || !pixKey || !pixPayload || remainingCents === null) {
    const missingKey = debt !== null && pixKey === null;
    return (
      <Screen contentContainerStyle={styles.page}>
        <Header onBack={() => router.back()} title="Pagamento via Pix" />
        <EmptyState
          action={
            missingKey
              ? {
                  label: 'Cadastrar chave Pix',
                  onPress: () => router.push('/settings/pix' as never),
                }
              : { label: 'Voltar ao pagamento', onPress: () => router.back() }
          }
          description={errorMessage}
          icon={QrCode}
          title="Não foi possível gerar o Pix"
        />
      </Screen>
    );
  }

  return (
    <Screen contentContainerStyle={styles.page} scroll>
      <Header
        onBack={() => router.back()}
        subtitle="Confirme o recebimento no banco antes de registrar."
        title="Pagamento via Pix"
      />
      <Card variant="outlined">
        <View style={styles.summary}>
          <AppText color="textMuted" variant="caption">
            Valor da cobrança
          </AppText>
          <AppText selectable variant="currency">
            {formatBRLCents(draft.amountCents)}
          </AppText>
          <AppText weight="semibold">{debt.customerName}</AppText>
          <AppText color="textSecondary" variant="bodySmall">
            {debt.description}
          </AppText>
        </View>
      </Card>
      <View style={styles.qrSection}>
        <View accessibilityLabel="QR Code Pix" style={styles.qrCode}>
          <QRCode
            backgroundColor="#FFFFFF"
            color="#10271F"
            quietZone={12}
            size={240}
            value={pixPayload}
          />
        </View>
        <View style={styles.keyBlock}>
          <AppText color="textMuted" variant="caption">
            Chave Pix
          </AppText>
          <AppText align="center" selectable variant="bodySmall" weight="semibold">
            {pixKey}
          </AppText>
        </View>
        <Button
          accessibilityLabel="Copiar código Pix"
          fullWidth
          icon={Copy}
          label="Copiar código Pix"
          onPress={() => void copyPayload()}
          variant="outline"
        />
      </View>
      <Pressable
        accessibilityLabel="Pagamento realizado"
        accessibilityRole="button"
        onPress={() => setConfirmationOpen(true)}
        style={styles.completedButton}
      >
        <View style={styles.completedButtonContent}>
          <Check color="#FFFFFF" size={20} strokeWidth={2.2} />
          <Text style={styles.completedButtonLabel}>Pagamento realizado</Text>
        </View>
      </Pressable>
      <PaymentConfirmationDialog
        amountCents={draft.amountCents}
        loading={isSaving}
        onCancel={() => setConfirmationOpen(false)}
        onConfirm={() => void confirmPayment()}
        paymentMethod="pix"
        remainingCents={remainingCents}
        visible={confirmationOpen}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { gap: 20, paddingBottom: 40 },
  summary: { alignItems: 'center', gap: 4 },
  qrSection: { alignItems: 'center', gap: 16 },
  qrCode: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
  },
  keyBlock: { width: '100%', alignItems: 'center', gap: 4 },
  completedButton: {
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
  completedButtonContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  completedButtonLabel: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
  },
});
