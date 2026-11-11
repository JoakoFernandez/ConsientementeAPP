import { Payment } from "../../domain/entities/Payment";
import { Session } from "../../domain/entities/Session";
import { Patient } from "../../domain/entities/Patient";
import { ClinicProfileRepository } from "../../domain/ports/ClinicProfileRepository";
import { PatientRepository } from "../../domain/ports/PatientRepository";
import { PaymentRepository } from "../../domain/ports/PaymentRepository";
import { SessionRepository } from "../../domain/ports/SessionRepository";
import { PaymentFrequency } from "../../domain/value-objects/PaymentFrequency";
import { PaymentStatus } from "../../domain/value-objects/PaymentStatus";
import { SessionStatus } from "../../domain/value-objects/SessionStatus";
import { RegisterPayment } from "../payments/RegisterPayment";

/** Marker stored in Payment.notes for the charge of a missed session. */
export const NO_SHOW_CHARGE_NOTE = "NO_SHOW";

/**
 * Fee of a session: the fee agreed for it, otherwise the patient's fee when they pay per session.
 * Monthly/weekly patients are not charged per session unless the session has its own fee.
 */
export function sessionFee(session: Session, patient: Patient | null): number {
  if (session.fee !== null && session.fee !== undefined) return session.fee;
  if (patient && patient.paymentFrequency === PaymentFrequency.PER_SESSION) return patient.paymentAmount;
  return 0;
}

/**
 * Records attendance and keeps the session's single charge in line with it:
 * attended -> the full fee; no-show -> the practice's no-show percentage of it (none at 0%).
 * A charge that was already paid is never changed or removed.
 */
export class MarkSessionAttendance {
  private readonly registerPayment: RegisterPayment;

  constructor(
    private readonly sessionRepo: SessionRepository,
    private readonly paymentRepo: PaymentRepository,
    private readonly patientRepo: PatientRepository,
    private readonly clinicRepo?: ClinicProfileRepository,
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
    if (existing?.status === PaymentStatus.PAID) return { charge: existing };

    const patient = await this.patientRepo.findById(session.patientId);
    const fee = sessionFee(session, patient);
    const percent = attended ? 100 : (await this.clinicRepo?.get())?.noShowFeePercent ?? 0;
    const amount = Math.round((fee * percent) / 100);
    const notes = attended ? "" : NO_SHOW_CHARGE_NOTE;

    if (amount <= 0) {
      if (existing) await this.paymentRepo.delete(existing.id);
      return { charge: null };
    }
    if (existing) {
      const updated = { ...existing, amount, notes, updatedAt: new Date() };
      await this.paymentRepo.save(updated);
      return { charge: updated };
    }
    const charge = await this.registerPayment.execute({
      patientId: session.patientId,
      sessionId: session.id,
      amount,
      date: session.date,
      frequency: PaymentFrequency.PER_SESSION,
      status: PaymentStatus.PENDING,
      notes,
    });
    return { charge };
  }
}
