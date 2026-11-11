export enum SessionStatus {
  WAITING_CONFIRMATION = "WAITING_CONFIRMATION",
  CONFIRMED = "CONFIRMED",
  SCHEDULED = "SCHEDULED",
  /** Attended. */
  COMPLETED = "COMPLETED",
  /** Did not attend. */
  NO_SHOW = "NO_SHOW",
  CANCELLED = "CANCELLED",
}
