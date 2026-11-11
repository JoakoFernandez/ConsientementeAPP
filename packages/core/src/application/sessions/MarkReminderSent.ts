import { SessionRepository } from "../../domain/ports/SessionRepository";

export class MarkReminderSent {
  constructor(private readonly sessionRepo: SessionRepository) {}

  async execute(id: string, at: Date = new Date()): Promise<void> {
    const session = await this.sessionRepo.findById(id);
    if (!session) throw new Error("Session not found");
    await this.sessionRepo.save({ ...session, reminderSentAt: at, updatedAt: new Date() });
  }
}
