import { SessionRepository } from "../../domain/ports/SessionRepository";
import { PaymentRepository } from "../../domain/ports/PaymentRepository";
import { SessionStatus } from "../../domain/value-objects/SessionStatus";
import { PaymentStatus } from "../../domain/value-objects/PaymentStatus";
import { CancelReason } from "../../domain/value-objects/CancelReason";

const ATTENDED = new Set<string>([SessionStatus.COMPLETED, SessionStatus.NO_SHOW]);

/**
 * Changes a session's status (use MarkSessionAttendance for COMPLETED / NO_SHOW).
 * Leaving an attended/no-show state removes the session's unpaid charge, so a session that
 * is removed or moved back to "booked" no longer bills the patient. Paid charges are kept.
 */
export class SetSessionStatus {
  constructor(
    private readonly sessionRepo: SessionRepository,
    private readonly paymentRepo?: PaymentRepository,
  ) {}

  async execute(id: string, status: SessionStatus, cancelReason?: CancelReason): Promise<void> {
    const session = await this.sessionRepo.findById(id);
    if (!session) throw new Error("Session not found");
    const wasAttended = ATTENDED.has(session.status);
    session.status = status;
    session.cancelReason = status === SessionStatus.CANCELLED ? cancelReason ?? CancelReason.REMOVED : null;
    session.updatedAt = new Date();
    await this.sessionRepo.save(session);

    if (wasAttended && !ATTENDED.has(status) && this.paymentRepo) {
      const charge = (await this.paymentRepo.findByPatientId(session.patientId)).find((p) => p.sessionId === session.id);
      if (charge && charge.status !== PaymentStatus.PAID) await this.paymentRepo.delete(charge.id);
    }
  }
}
