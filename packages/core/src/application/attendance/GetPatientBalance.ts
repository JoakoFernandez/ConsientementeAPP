import { PaymentRepository } from "../../domain/ports/PaymentRepository";
import { PaymentStatus } from "../../domain/value-objects/PaymentStatus";

export const OVERDUE_AFTER_DAYS = 30;

export interface PatientBalance {
  /** Everything charged or paid. */
  charged: number;
  paid: number;
  /** Still owed. */
  pending: number;
  /** Part of `pending` older than OVERDUE_AFTER_DAYS. */
  overdue: number;
}

export class GetPatientBalance {
  constructor(private readonly paymentRepo: PaymentRepository) {}

  async execute(patientId: string, now: Date = new Date()): Promise<PatientBalance> {
    const payments = await this.paymentRepo.findByPatientId(patientId);
    const overdueBefore = new Date(now.getFullYear(), now.getMonth(), now.getDate() - OVERDUE_AFTER_DAYS);
    const balance: PatientBalance = { charged: 0, paid: 0, pending: 0, overdue: 0 };
    for (const p of payments) {
      balance.charged += p.amount;
      if (p.status === PaymentStatus.PAID) {
        balance.paid += p.amount;
      } else {
        balance.pending += p.amount;
        if (p.status === PaymentStatus.OVERDUE || p.date < overdueBefore) balance.overdue += p.amount;
      }
    }
    return balance;
  }
}
