/** Why a session was cancelled. Legacy cancelled sessions without a reason count as REMOVED. */
export enum CancelReason {
  /** Removed from the day plan by the professional ("Quitar"). Hidden in the day plan. */
  REMOVED = "REMOVED",
  /** Regular slot on a national holiday. Shown greyed, can be reactivated. */
  HOLIDAY = "HOLIDAY",
  /** Regular slot during the professional's vacation. Shown greyed, can be reactivated. */
  VACATION = "VACATION",
  /**
   * Placeholder left at a regular slot whose session was moved elsewhere, so the slot is not
   * re-created. Hidden in the day plan and not counted as a cancellation.
   */
  RESCHEDULED = "RESCHEDULED",
}
