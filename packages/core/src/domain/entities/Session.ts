import { SessionStatus } from "../value-objects/SessionStatus";
import { CancelReason } from "../value-objects/CancelReason";

export interface Session {
  id: string;
  patientId: string;
  date: Date;
  duration: number;
  notes: string;
  status: SessionStatus;
  /** Only meaningful when status is CANCELLED. */
  cancelReason: CancelReason | null;
  /** SessionType id, if a type was chosen. */
  typeId: string | null;
  /** Fee agreed for this session; null = the patient's fee. */
  fee: number | null;
  /** Video-call link for online sessions ("" if none). */
  videoLink: string;
  /** When a WhatsApp reminder was last sent for this session. */
  reminderSentAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}
