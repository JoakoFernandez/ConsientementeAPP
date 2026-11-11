import { Payment } from "../../domain/entities/Payment";
import { PaymentRepository } from "../../domain/ports/PaymentRepository";
import { PaymentFrequency } from "../../domain/value-objects/PaymentFrequency";
import { PaymentStatus } from "../../domain/value-objects/PaymentStatus";
import { InvoiceStatus } from "../../domain/value-objects/InvoiceStatus";
import { newId } from "../../utils/uuid";
import { PaymentMethod } from "../../domain/value-objects/PaymentMethod";

export class RegisterPayment {
  constructor(private readonly paymentRepo: PaymentRepository) {}

  async execute(input: RegisterPaymentInput): Promise<Payment> {
    const status = input.status ?? PaymentStatus.PAID;
    const payment: Payment = {
      id: newId(),
      patientId: input.patientId,
      sessionId: input.sessionId ?? null,
      amount: input.amount,
      date: input.date,
      frequency: input.frequency,
      status,
      invoiceStatus: input.invoiceStatus ?? InvoiceStatus.PENDING,
      method: status === PaymentStatus.PAID ? input.method ?? null : null,
      receiptNumber: null,
      notes: input.notes ?? "",
      periodStart: input.periodStart ?? null,
      periodEnd: input.periodEnd ?? null,
      paidAt: status === PaymentStatus.PAID ? new Date() : null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    await this.paymentRepo.save(payment);
    return payment;
  }
}

export interface RegisterPaymentInput {
  patientId: string;
  sessionId?: string;
  amount: number;
  date: Date;
  frequency: PaymentFrequency;
  status?: PaymentStatus;
  invoiceStatus?: InvoiceStatus;
  method?: PaymentMethod;
  notes?: string;
  periodStart?: Date;
  periodEnd?: Date;
}
