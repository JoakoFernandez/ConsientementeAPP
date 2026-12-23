import { create } from "zustand";
import { Payment, InvoiceStatus, PaymentMethod, PaymentStatus, paidOn } from "@consientemente/core";
import {
  RegisterPayment,
  MarkPaymentAsPaid,
  SetPaymentInvoiceStatus,
  IssueReceipt,
} from "@consientemente/core";
import { createPaymentRepository, createClinicProfileRepository } from "../adapters/repositoryFactory";

const repo = createPaymentRepository();
const registerUseCase = new RegisterPayment(repo);
const markPaidUseCase = new MarkPaymentAsPaid(repo);
const setInvoiceStatusUseCase = new SetPaymentInvoiceStatus(repo);
const issueReceiptUseCase = new IssueReceipt(repo, createClinicProfileRepository());

interface PaymentState {
  payments: Payment[];
  loading: boolean;
  loadByRange: (from: Date, to: Date) => Promise<void>;
  /** Charges dated in [from, to) plus payments received in it (an older charge paid today shows today). */
  loadForPeriod: (from: Date, to: Date) => Promise<void>;
  loadByPatient: (patientId: string) => Promise<void>;
  register: (input: Parameters<typeof registerUseCase.execute>[0]) => Promise<Payment>;
  markPaid: (id: string, method?: PaymentMethod) => Promise<void>;
  /** Assigns (once) and returns the receipt number of a paid payment. */
  issueReceipt: (id: string) => Promise<Payment>;
  setInvoiceStatus: (id: string, invoiceStatus: InvoiceStatus) => Promise<void>;
}

// Only the latest load may replace the shared list.
let lastLoad = 0;

export const usePaymentStore = create<PaymentState>((set) => {
  async function load(fetch: () => Promise<Payment[]>) {
    const token = ++lastLoad;
    set({ loading: true });
    try {
      const payments = await fetch();
      if (token === lastLoad) set({ payments });
    } finally {
      if (token === lastLoad) set({ loading: false });
    }
  }

  return {
    payments: [],
    loading: false,
    loadByRange: (from, to) => load(() => repo.findByDateRange(from, to)),
    loadForPeriod: (from, to) =>
      load(async () => {
        const inRange = (d: Date) => d >= from && d < to;
        return (await repo.findAll()).filter((p) => inRange(new Date(p.date)) || (p.status === PaymentStatus.PAID && inRange(paidOn(p))));
      }),
    loadByPatient: (patientId) => load(() => repo.findByPatientId(patientId)),
    register: async (input) => {
      const payment = await registerUseCase.execute(input);
      set((state) => ({ payments: [...state.payments, payment] }));
      return payment;
    },
    markPaid: async (id, method) => {
      await markPaidUseCase.execute(id, method);
      const updated = await repo.findById(id);
      if (!updated) return;
      set((state) => ({ payments: state.payments.map((p) => (p.id === id ? updated : p)) }));
    },
    issueReceipt: async (id) => {
      const issued = await issueReceiptUseCase.execute(id);
      set((state) => ({ payments: state.payments.map((p) => (p.id === id ? issued : p)) }));
      return issued;
    },
    setInvoiceStatus: async (id: string, invoiceStatus: InvoiceStatus) => {
      await setInvoiceStatusUseCase.execute(id, invoiceStatus);
      set((state) => ({
        payments: state.payments.map((p) =>
          p.id === id ? { ...p, invoiceStatus, updatedAt: new Date() } : p
        ),
      }));
    },
  };
});
