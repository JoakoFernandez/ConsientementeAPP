/** Kind of session offered (individual, couple, family, online...) with its default length and fee. */
export interface SessionType {
  id: string;
  name: string;
  /** Minutes. */
  duration: number;
  /** Default fee; 0 = use the patient's own fee. */
  fee: number;
  isOnline: boolean;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}
