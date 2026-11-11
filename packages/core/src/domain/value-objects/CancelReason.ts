/** Why a session was cancelled. Legacy cancelled sessions without a reason count as REMOVED. */
export enum CancelReason {
  /** Removed from the day plan by the professional ("Quitar"). Hidden in the day plan. */
  REMOVED = "REMOVED",
  /** Regular slot on a national holiday. Shown greyed, can be reactivated. */
  HOLIDAY = "HOLIDAY",
  /** Regular slot during the professional's vacation. Shown greyed, can be reactivated. */
  VACATION = "VACATION",
}
