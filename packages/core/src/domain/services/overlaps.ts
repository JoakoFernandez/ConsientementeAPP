import { Session } from "../entities/Session";
import { SessionStatus } from "../value-objects/SessionStatus";

const BOOKED = new Set<string>([SessionStatus.WAITING_CONFIRMATION, SessionStatus.CONFIRMED, SessionStatus.SCHEDULED]);

export interface SlotCandidate {
  /** Session being moved (ignored in the comparison). */
  id?: string;
  date: Date;
  /** Minutes. */
  duration: number;
}

/** Booked sessions whose time range intersects the candidate's (touching ends do not overlap). */
export function findOverlaps(candidate: SlotCandidate, sessions: Session[]): Session[] {
  const start = candidate.date.getTime();
  const end = start + candidate.duration * 60_000;
  return sessions.filter((s) => {
    if (s.id === candidate.id || !BOOKED.has(s.status)) return false;
    const sStart = new Date(s.date).getTime();
    const sEnd = sStart + s.duration * 60_000;
    return start < sEnd && sStart < end;
  });
}
