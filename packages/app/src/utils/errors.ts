import { toast } from "../components/ui/Toast";
import { t } from "../i18n";

// Core use-cases throw short English messages; map the ones a user can trigger to i18n keys.
const CORE_ERRORS: Record<string, string> = {
  "Clinic name is required": "errors.clinicNameRequired",
  "Name is required": "errors.nameRequired",
  "Invalid birth date": "errors.invalidBirthDate",
  "Invalid date": "errors.invalidDate",
  "Invalid duration": "errors.invalidDuration",
  "Invalid fee": "errors.invalidFee",
  "No-show fee must be between 0 and 100%": "errors.noShowPercent",
  "Note is empty": "errors.noteEmpty",
  "Only booked sessions can be rescheduled": "errors.notMovable",
  "Only paid payments get a receipt": "errors.receiptNeedsPaid",
  "Start date is after end date": "errors.startAfterEnd",
  "Range too long": "errors.rangeTooLong",
  "Holiday changes apply to a single day": "errors.singleDay",
  PERSIST_FAILED: "errors.persistFailed",
};

/** Message to show for an error thrown by core, the vault or the browser. */
export function errorMessage(e: unknown): string {
  const raw = e instanceof Error ? e.message : String(e);
  const key = CORE_ERRORS[raw];
  return key ? t(key) : t("errors.generic");
}

/**
 * Runs a user action: shows `success` as a toast when it worked, the translated error otherwise.
 * Returns the result, or undefined when it failed.
 */
export async function attempt<T>(action: () => Promise<T>, success?: string, undo?: () => unknown): Promise<T | undefined> {
  try {
    const result = await action();
    if (success) toast(success, undo ? { action: { label: t("common.undo"), onPress: undo } } : {});
    return result;
  } catch (e) {
    console.error(e);
    toast(errorMessage(e), { kind: "error" });
    return undefined;
  }
}
