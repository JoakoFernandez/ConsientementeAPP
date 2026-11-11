import { SessionRepository } from "../../domain/ports/SessionRepository";
import { SessionStatus } from "../../domain/value-objects/SessionStatus";
import { CancelReason } from "../../domain/value-objects/CancelReason";

export class CancelSession {
  constructor(private readonly sessionRepo: SessionRepository) {}

  async execute(id: string): Promise<void> {
    const session = await this.sessionRepo.findById(id);
    if (!session) throw new Error("Session not found");
    session.status = SessionStatus.CANCELLED;
    session.cancelReason = CancelReason.REMOVED;
    session.updatedAt = new Date();
    await this.sessionRepo.save(session);
  }
}
