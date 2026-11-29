import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { AppText } from '@/components/ui';
import type { NewPaymentMethod } from '@/features/payments/domain/paymentUtils';
import { PAYMENT_METHOD_LABELS } from '@/features/payments/domain/paymentUtils';
import { useTheme } from '@/hooks/useTheme';
import { formatBRLCents } from '@/utils/currency';

export interface PaymentConfirmationDialogProps {
  amountCents: number;
  remainingCents: number;
  paymentMethod: NewPaymentMethod;
  visible: boolean;
  loading?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function PaymentConfirmationDialog({
  amountCents,
  remainingCents,
  paymentMethod,
  visible,
  loading = false,
  onCancel,
  onConfirm,
}: PaymentConfirmationDialogProps) {
  const { tokens } = useTheme();

  return (
    <Modal
      animationType="fade"
      onRequestClose={loading ? undefined : onCancel}
      presentationStyle="overFullScreen"
      transparent
      visible={visible}
    >
      <View style={[styles.backdrop, { backgroundColor: `${tokens.colors.overlay}A6` }]}>
        <Pressable
          accessibilityLabel="Fechar confirmação de pagamento"
          accessibilityRole="button"
          onPress={loading ? undefined : onCancel}
          style={StyleSheet.absoluteFill}
        />
        <View
          accessibilityViewIsModal
          style={[
            styles.dialog,
            {
              backgroundColor: tokens.colors.surface,
              borderColor: tokens.colors.border,
              borderRadius: tokens.radius.xl,
            },
            tokens.shadows.lg,
          ]}
        >
          <View style={styles.copy}>
            <AppText accessibilityRole="header" variant="h3">
              Registrar este pagamento?
            </AppText>
            <AppText color="textSecondary">
              {formatBRLCents(amountCents)} via {PAYMENT_METHOD_LABELS[paymentMethod]}. O saldo
              ficará em {formatBRLCents(remainingCents)}.
            </AppText>
          </View>
          <View style={styles.actions}>
            <Pressable
              accessibilityLabel="Cancelar confirmação"
              accessibilityRole="button"
              disabled={loading}
              onPress={onCancel}
              style={[
                styles.actionButton,
                styles.cancelButton,
                { backgroundColor: tokens.colors.surface, borderColor: tokens.colors.border },
              ]}
            >
              <Text style={[styles.cancelLabel, { color: tokens.colors.foreground }]}>
                Cancelar
              </Text>
            </Pressable>
            <Pressable
              accessibilityLabel="Confirmar pagamento"
              accessibilityRole="button"
              accessibilityState={{ busy: loading, disabled: loading }}
              disabled={loading}
              onPress={onConfirm}
              style={[styles.actionButton, styles.confirmButton]}
            >
              {loading ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <Text style={styles.confirmLabel}>Confirmar pagamento</Text>
              )}
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  dialog: { width: '100%', maxWidth: 440, gap: 24, padding: 22, borderWidth: 1 },
  copy: { gap: 8 },
  actions: { flexDirection: 'row', gap: 10 },
  actionButton: {
    minHeight: 52,
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
  },
  cancelButton: { borderWidth: 1 },
  confirmButton: { backgroundColor: '#245640', opacity: 1 },
  cancelLabel: { fontSize: 14, fontWeight: '600', textAlign: 'center' },
  confirmLabel: { color: '#FFFFFF', fontSize: 14, fontWeight: '600', textAlign: 'center' },
});
