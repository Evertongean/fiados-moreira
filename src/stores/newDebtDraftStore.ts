import { create } from 'zustand';

import type { DebtCustomerFormValues } from '@/features/debts/domain/debtSchemas';

const EMPTY_CUSTOMER: DebtCustomerFormValues = {
  name: '',
  phone: '',
  address: '',
};

interface NewDebtDraftState {
  customer: DebtCustomerFormValues;
  customerCompletionVersion: number;
  setCustomerDraft: (customer: DebtCustomerFormValues) => void;
  completeCustomerDraft: (customer: DebtCustomerFormValues) => void;
  reset: () => void;
}

export const useNewDebtDraftStore = create<NewDebtDraftState>((set) => ({
  customer: EMPTY_CUSTOMER,
  customerCompletionVersion: 0,
  setCustomerDraft: (customer) => set({ customer }),
  completeCustomerDraft: (customer) =>
    set((state) => ({
      customer,
      customerCompletionVersion: state.customerCompletionVersion + 1,
    })),
  reset: () => set({ customer: EMPTY_CUSTOMER, customerCompletionVersion: 0 }),
}));
