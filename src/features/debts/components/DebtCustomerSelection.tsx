import { ChevronRight, UserRoundPlus, Users } from 'lucide-react-native';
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
  const matches = useMemo(() => {
    const textQuery = normalizeSearchText(query);
    const phoneQuery = normalizePhoneSearch(query);
    if (!textQuery && !phoneQuery) return [];
    return customers
      .filter((customer) => {
        const nameMatches = textQuery && normalizeSearchText(customer.name).includes(textQuery);
        const phoneMatches =
          phoneQuery &&
          [customer.phone, customer.whatsapp].some((phone) =>
            normalizePhoneSearch(phone ?? '').includes(phoneQuery),
          );
        return nameMatches || phoneMatches;
      })
      .slice(0, 8);
  }, [customers, query]);
  const hasQuery = Boolean(query.trim());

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

      {hasQuery ? (
        matches.length ? (
          <View accessibilityLabel="Clientes encontrados" style={styles.results}>
            {matches.map((customer) => {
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
                  <View style={styles.resultCopy}>
                    <AppText weight="semibold">{customer.name}</AppText>
                    <AppText color="textSecondary" variant="bodySmall">
                      {phone ?? 'Sem telefone cadastrado'}
                    </AppText>
                  </View>
                  <ChevronRight color={tokens.colors.primary} size={20} />
                </Pressable>
              );
            })}
          </View>
        ) : (
          <AppText align="center" color="textMuted" variant="bodySmall">
            Nenhum cliente encontrado. Tente outro nome ou telefone.
          </AppText>
        )
      ) : (
        <View style={styles.empty}>
          <View
            style={[
              styles.emptyIcon,
              { backgroundColor: tokens.colors.secondary, borderRadius: tokens.radius.full },
            ]}
          >
            <Users color={tokens.colors.primary} size={30} strokeWidth={1.8} />
          </View>
          <AppText align="center" color="textSecondary" variant="bodySmall">
            Busque um cliente existente ou cadastre um novo cliente.
          </AppText>
        </View>
      )}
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
  results: { gap: 8 },
  result: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderWidth: 1,
  },
  resultCopy: { flex: 1, gap: 2 },
  empty: { alignItems: 'center', gap: 12, paddingVertical: 28 },
  emptyIcon: { width: 64, height: 64, alignItems: 'center', justifyContent: 'center' },
});
