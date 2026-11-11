import { PaymentFrequency } from "../value-objects/PaymentFrequency";
import { PaymentStatus } from "../value-objects/PaymentStatus";
import { InvoiceStatus } from "../value-objects/InvoiceStatus";
import { PaymentMethod } from "../value-objects/PaymentMethod";

export interface Payment {
  id: string;
  patientId: string;
  /** Session this charge belongs to (auto-created on attendance), if any. */
  sessionId: string | null;
  amount: number;
  date: Date;
  frequency: PaymentFrequency;
  status: PaymentStatus;
  invoiceStatus: InvoiceStatus;
  /** How it was paid; null while pending or for old records. */
  method: PaymentMethod | null;
  /** Internal receipt number once a receipt was issued. */
  receiptNumber: number | null;
  notes: string;
  periodStart: Date | null;
  periodEnd: Date | null;
  paidAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}
