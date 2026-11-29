import { ChevronRight, UserRound, UserRoundPlus } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AppText, SearchInput } from '@/components/ui';
import type { CustomerRow } from '@/database/schema';
import { normalizeSearchText } from '@/features/customers/domain/customerUtils';
import { useTheme } from '@/hooks/useTheme';
import { formatBrazilianPhone, normalizePhoneSearch } from '@/utils/phone';

interface DebtCustomerSelectionProps {
  customers: CustomerRow[];
  onCreateCustomer: () => void;
  onSelectCustomer: (customer: CustomerRow) => void;
}

export function DebtCustomerSelection({
  customers,
  onCreateCustomer,
  onSelectCustomer,
}: DebtCustomerSelectionProps) {
  const { tokens } = useTheme();
  const [query, setQuery] = useState('');
  const visibleCustomers = useMemo(() => {
    const textQuery = normalizeSearchText(query);
    const phoneQuery = normalizePhoneSearch(query);
    return customers
      .filter((customer) => {
        if (!textQuery && !phoneQuery) return true;
        const nameMatches = textQuery && normalizeSearchText(customer.name).includes(textQuery);
        const phoneMatches =
          phoneQuery &&
          [customer.phone, customer.whatsapp].some((phone) =>
            normalizePhoneSearch(phone ?? '').includes(phoneQuery),
          );
        return nameMatches || phoneMatches;
      })
      .sort(
        (left, right) =>
          left.name.localeCompare(right.name, 'pt-BR', { sensitivity: 'base' }) ||
          left.id.localeCompare(right.id),
      );
  }, [customers, query]);
  const hasQuery = Boolean(query.trim());
  const customerCountLabel = `${visibleCustomers.length} ${visibleCustomers.length === 1 ? 'cliente' : 'clientes'}`;

  return (
    <View style={styles.container}>
      <SearchInput
        accessibilityLabel="Buscar cliente existente"
        label="Buscar cliente existente"
        onChangeText={setQuery}
        placeholder="Nome ou telefone"
        value={query}
      />
      <Pressable
        accessibilityLabel="Novo cliente"
        accessibilityRole="button"
        onPress={onCreateCustomer}
        style={styles.newCustomerButton}
      >
        <UserRoundPlus color="#FFFFFF" size={20} strokeWidth={2.2} />
        <Text style={styles.newCustomerButtonLabel}>Novo cliente</Text>
      </Pressable>

      <View style={styles.listSection}>
        <View style={styles.listHeader}>
          <AppText variant="h4">Clientes cadastrados</AppText>
          <AppText color="textSecondary" variant="bodySmall">
            {customerCountLabel}
          </AppText>
        </View>

        {visibleCustomers.length ? (
          <View
            accessibilityLabel={`Clientes cadastrados, ${customerCountLabel}`}
            style={styles.results}
          >
            {visibleCustomers.map((customer) => {
              const phone = formatBrazilianPhone(customer.whatsapp ?? customer.phone);
              return (
                <Pressable
                  accessibilityLabel={`Selecionar ${customer.name}`}
                  accessibilityRole="button"
                  key={customer.id}
                  onPress={() => onSelectCustomer(customer)}
                  style={[
                    styles.result,
                    {
                      backgroundColor: tokens.colors.surface,
                      borderColor: tokens.colors.border,
                      borderRadius: tokens.radius.md,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.customerIcon,
                      {
                        backgroundColor: tokens.colors.secondary,
                        borderRadius: tokens.radius.full,
                      },
                    ]}
                  >
                    <UserRound color={tokens.colors.primary} size={21} strokeWidth={1.9} />
                  </View>
                  <View style={styles.resultCopy}>
                    <AppText weight="semibold">{customer.name}</AppText>
                    <AppText color="textSecondary" variant="bodySmall">
                      {phone ?? 'Selecionar cliente'}
                    </AppText>
                  </View>
                  <ChevronRight color={tokens.colors.textMuted} size={20} />
                </Pressable>
              );
            })}
          </View>
        ) : (
          <AppText align="center" color="textMuted" variant="bodySmall">
            {hasQuery
              ? 'Nenhum cliente encontrado. Tente outro nome ou telefone.'
              : 'Nenhum cliente cadastrado.'}
          </AppText>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 16 },
  newCustomerButton: {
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
  newCustomerButtonLabel: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
  },
  listSection: { gap: 12 },
  listHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  results: { gap: 8 },
  result: {
    minHeight: 76,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderWidth: 1,
  },
  customerIcon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  resultCopy: { flex: 1, gap: 2 },
});
