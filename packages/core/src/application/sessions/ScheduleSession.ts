import { Session } from "../../domain/entities/Session";
import { SessionRepository } from "../../domain/ports/SessionRepository";
import { SessionStatus } from "../../domain/value-objects/SessionStatus";
import { CancelReason } from "../../domain/value-objects/CancelReason";
import { newId } from "../../utils/uuid";

export class ScheduleSession {
  constructor(private readonly sessionRepo: SessionRepository) {}

  async execute(input: ScheduleSessionInput): Promise<Session> {
    const session: Session = {
      id: newId(),
      patientId: input.patientId,
      date: input.date,
      duration: input.duration,
      notes: input.notes ?? "",
      status: input.status ?? SessionStatus.WAITING_CONFIRMATION,
      cancelReason: input.status === SessionStatus.CANCELLED ? input.cancelReason ?? CancelReason.REMOVED : null,
      typeId: input.typeId ?? null,
      fee: input.fee ?? null,
      videoLink: (input.videoLink ?? "").trim(),
      reminderSentAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    await this.sessionRepo.save(session);
    return session;
  }
}

export interface ScheduleSessionInput {
  patientId: string;
  date: Date;
  duration: number;
  notes?: string;
  status?: SessionStatus;
  cancelReason?: CancelReason;
  typeId?: string | null;
  fee?: number | null;
  videoLink?: string;
}
