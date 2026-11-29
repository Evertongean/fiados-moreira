import { create } from 'zustand';

export interface PixPaymentDraft {
  debtId: string;
  operationId: string;
  amountCents: number;
  notes: string;
}

interface PaymentDraftState {
  pix: PixPaymentDraft | null;
  setPix: (draft: PixPaymentDraft) => void;
  reset: () => void;
}

export const usePaymentDraftStore = create<PaymentDraftState>((set) => ({
  pix: null,
  setPix: (pix) => set({ pix }),
  reset: () => set({ pix: null }),
}));
