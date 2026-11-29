import { DebtFormScreen } from '@/features/debts/DebtFormScreen';
import { useLocalSearchParams } from 'expo-router';
import { getRouteId } from '@/utils/routes';

export default function NewDebtRoute() {
  const { customerId } = useLocalSearchParams<{
    customerId?: string | string[];
  }>();
  return <DebtFormScreen initialCustomerId={getRouteId(customerId) ?? undefined} mode="create" />;
}
