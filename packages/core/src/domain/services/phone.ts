// WhatsApp links (wa.me) need the number in international format, digits only.
// Paraguay: country code 595; mobiles are written locally as 09XX XXX XXX.

const PY_CODE = "595";

/** Normalises a phone as typed ("0981 123 456", "+595 981 123456", "981123456") or returns null. */
export function toWhatsAppNumber(input: string): string | null {
  const raw = input.trim();
  if (!raw) return null;
  const international = raw.startsWith("+") || raw.startsWith("00");
  let digits = raw.replace(/\D/g, "");
  if (raw.startsWith("00")) digits = digits.slice(2);

  if (international) return digits.length >= 8 && digits.length <= 15 ? digits : null;
  if (digits.startsWith(PY_CODE)) return digits.length >= 11 && digits.length <= 12 ? digits : null;
  if (digits.startsWith("0")) digits = digits.slice(1);
  // Local numbers: 9 digits for mobiles (9XX XXX XXX), 8–9 for landlines (21 XXX XXX).
  return digits.length >= 8 && digits.length <= 9 ? PY_CODE + digits : null;
}
