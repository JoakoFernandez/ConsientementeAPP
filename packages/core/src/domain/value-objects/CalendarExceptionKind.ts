export enum CalendarExceptionKind {
  /** Professional's vacation / days off. */
  VACATION = "VACATION",
  /** Extra national holiday decreed by the Executive (Ley 7544/2025, art. 4) not yet built in. */
  EXTRA_HOLIDAY = "EXTRA_HOLIDAY",
  /** A built-in holiday that is a working day this year (e.g. a decree moved it elsewhere). */
  WORKING_DAY = "WORKING_DAY",
}
