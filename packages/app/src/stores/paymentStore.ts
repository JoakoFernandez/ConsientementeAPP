import { create } from "zustand";
import { Payment, InvoiceStatus, PaymentMethod } from "@consientemente/core";
import {
  RegisterPayment,
  MarkPaymentAsPaid,
  SetPaymentInvoiceStatus,
  GetPaymentsByDateRange,
  GetPatientPayments,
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
  loadByDate: (date: Date) => Promise<void>;
  loadByRange: (from: Date, to: Date) => Promise<void>;
  loadByPatient: (patientId: string) => Promise<void>;
  loadPending: () => Promise<void>;
  register: (input: Parameters<typeof registerUseCase.execute>[0]) => Promise<Payment>;
  markPaid: (id: string, method?: PaymentMethod) => Promise<void>;
  /** Assigns (once) and returns the receipt number of a paid payment. */
  issueReceipt: (id: string) => Promise<Payment>;
  setInvoiceStatus: (id: string, invoiceStatus: InvoiceStatus) => Promise<void>;
}

export const usePaymentStore = create<PaymentState>((set) => ({
  payments: [],
  loading: false,
  loadByDate: async (date: Date) => {
    set({ loading: true });
    const payments = await repo.findByDate(date);
    set({ payments, loading: false });
  },
  loadByRange: async (from: Date, to: Date) => {
    set({ loading: true });
    const payments = await repo.findByDateRange(from, to);
    set({ payments, loading: false });
  },
  loadByPatient: async (patientId: string) => {
    set({ loading: true });
    const payments = await repo.findByPatientId(patientId);
    set({ payments, loading: false });
  },
  loadPending: async () => {
    set({ loading: true });
    const payments = await repo.findPending();
    set({ payments, loading: false });
  },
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
}));
