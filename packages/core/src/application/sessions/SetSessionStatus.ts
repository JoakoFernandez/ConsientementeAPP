import { SessionRepository } from "../../domain/ports/SessionRepository";
import { SessionStatus } from "../../domain/value-objects/SessionStatus";
import { CancelReason } from "../../domain/value-objects/CancelReason";

export class SetSessionStatus {
  constructor(private readonly sessionRepo: SessionRepository) {}

  async execute(id: string, status: SessionStatus, cancelReason?: CancelReason): Promise<void> {
    const session = await this.sessionRepo.findById(id);
    if (!session) throw new Error("Session not found");
    session.status = status;
    session.cancelReason = status === SessionStatus.CANCELLED ? cancelReason ?? CancelReason.REMOVED : null;
    session.updatedAt = new Date();
    await this.sessionRepo.save(session);
  }
}
