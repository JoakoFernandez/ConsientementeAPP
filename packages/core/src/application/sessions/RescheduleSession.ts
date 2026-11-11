import { Session } from "../../domain/entities/Session";
import { SessionRepository } from "../../domain/ports/SessionRepository";
import { SessionStatus } from "../../domain/value-objects/SessionStatus";

const MOVABLE = new Set<string>([SessionStatus.WAITING_CONFIRMATION, SessionStatus.CONFIRMED, SessionStatus.SCHEDULED]);

/**
 * Moves a booked session. A confirmed session goes back to "waiting for confirmation" and the
 * reminder is cleared, because the patient has to confirm the new time.
 */
export class RescheduleSession {
  constructor(private readonly sessionRepo: SessionRepository) {}

  async execute(id: string, date: Date, duration?: number): Promise<Session> {
    const session = await this.sessionRepo.findById(id);
    if (!session) throw new Error("Session not found");
    if (!MOVABLE.has(session.status)) throw new Error("Only booked sessions can be rescheduled");
    if (Number.isNaN(date.getTime())) throw new Error("Invalid date");
    const moved: Session = {
      ...session,
      date,
      duration: duration ?? session.duration,
      status: session.status === SessionStatus.CONFIRMED ? SessionStatus.WAITING_CONFIRMATION : session.status,
      reminderSentAt: null,
      updatedAt: new Date(),
    };
    await this.sessionRepo.save(moved);
    return moved;
  }
}
