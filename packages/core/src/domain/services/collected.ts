import { Payment } from "../entities/Payment";
import { PaymentStatus } from "../value-objects/PaymentStatus";

/** When money was received: the payment date for old records without `paidAt`. */
export const paidOn = (p: Payment): Date => (p.paidAt ? new Date(p.paidAt) : new Date(p.date));

/** Total actually received in [from, to), whatever day the charge itself belongs to. */
export function collectedBetween(payments: Payment[], from: Date, to: Date): number {
  return payments
    .filter((p) => p.status === PaymentStatus.PAID && paidOn(p) >= from && paidOn(p) < to)
    .reduce((sum, p) => sum + p.amount, 0);
}
