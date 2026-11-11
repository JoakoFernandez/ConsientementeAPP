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
  createdAt: Date;
  updatedAt: Date;
}
