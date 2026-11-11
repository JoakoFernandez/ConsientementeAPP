import { Payment } from "../../domain/entities/Payment";
import { CLINIC_PROFILE_DEFAULTS } from "../../domain/entities/ClinicProfile";
import { PaymentRepository } from "../../domain/ports/PaymentRepository";
import { ClinicProfileRepository } from "../../domain/ports/ClinicProfileRepository";
import { PaymentStatus } from "../../domain/value-objects/PaymentStatus";

/** Gives a paid payment the next receipt number (once; issuing again returns the same number). */
export class IssueReceipt {
  constructor(
    private readonly paymentRepo: PaymentRepository,
    private readonly clinicRepo: ClinicProfileRepository,
  ) {}

  async execute(paymentId: string): Promise<Payment> {
    const payment = await this.paymentRepo.findById(paymentId);
    if (!payment) throw new Error("Payment not found");
    if (payment.receiptNumber) return payment;
    if (payment.status !== PaymentStatus.PAID) throw new Error("Only paid payments get a receipt");
    const profile = await this.clinicRepo.get();
    if (!profile) throw new Error("Clinic profile not found");

    const number = profile.nextReceiptNumber || CLINIC_PROFILE_DEFAULTS.nextReceiptNumber;
    await this.clinicRepo.save({ ...profile, nextReceiptNumber: number + 1, updatedAt: new Date() });
    const issued = { ...payment, receiptNumber: number, updatedAt: new Date() };
    await this.paymentRepo.save(issued);
    return issued;
  }
}
