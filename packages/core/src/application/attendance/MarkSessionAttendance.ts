import { Payment } from "../../domain/entities/Payment";
import { PatientRepository } from "../../domain/ports/PatientRepository";
import { PaymentRepository } from "../../domain/ports/PaymentRepository";
import { SessionRepository } from "../../domain/ports/SessionRepository";
import { PaymentFrequency } from "../../domain/value-objects/PaymentFrequency";
import { PaymentStatus } from "../../domain/value-objects/PaymentStatus";
import { SessionStatus } from "../../domain/value-objects/SessionStatus";
import { RegisterPayment } from "../payments/RegisterPayment";

/**
 * Records whether the patient attended. Attended sessions of PER_SESSION patients get a PENDING
 * charge for the patient's fee (once per session); switching to "did not attend" removes that charge
 * if it has not been paid yet.
 */
export class MarkSessionAttendance {
  private readonly registerPayment: RegisterPayment;

  constructor(
    private readonly sessionRepo: SessionRepository,
    private readonly paymentRepo: PaymentRepository,
    private readonly patientRepo: PatientRepository,
  ) {
    this.registerPayment = new RegisterPayment(paymentRepo);
  }

  async execute(sessionId: string, attended: boolean): Promise<{ charge: Payment | null }> {
    const session = await this.sessionRepo.findById(sessionId);
    if (!session) throw new Error("Session not found");

    session.status = attended ? SessionStatus.COMPLETED : SessionStatus.NO_SHOW;
    session.cancelReason = null;
    session.updatedAt = new Date();
    await this.sessionRepo.save(session);

    const existing = (await this.paymentRepo.findByPatientId(session.patientId)).find((p) => p.sessionId === session.id) ?? null;

    if (!attended) {
      if (existing && existing.status !== PaymentStatus.PAID) await this.paymentRepo.delete(existing.id);
      return { charge: null };
    }
    if (existing) return { charge: existing };

    const patient = await this.patientRepo.findById(session.patientId);
    if (!patient || patient.paymentFrequency !== PaymentFrequency.PER_SESSION || patient.paymentAmount <= 0) {
      return { charge: null };
    }
    const charge = await this.registerPayment.execute({
      patientId: patient.id,
      sessionId: session.id,
      amount: patient.paymentAmount,
      date: session.date,
      frequency: PaymentFrequency.PER_SESSION,
      status: PaymentStatus.PENDING,
    });
    return { charge };
  }
}
