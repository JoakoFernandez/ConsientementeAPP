export interface ClinicProfile {
  id: string;
  clinicName: string;
  psychologistName: string;
  /** Tax id (RUC) shown on receipts. */
  ruc: string;
  address: string;
  phone: string;
  /** Next receipt number to issue (starts at 1). */
  nextReceiptNumber: number;
  /** Percentage of the session fee charged on a no-show (0 = no charge). */
  noShowFeePercent: number;
  /** Default video-call link for online sessions. */
  defaultVideoLink: string;
  /** WhatsApp reminder text with {nombre} {fecha} {hora} {profesional} {enlace}; "" = default text. */
  reminderTemplate: string;
  createdAt: Date;
  updatedAt: Date;
}

export const CLINIC_PROFILE_DEFAULTS = {
  ruc: "",
  address: "",
  phone: "",
  nextReceiptNumber: 1,
  noShowFeePercent: 0,
  defaultVideoLink: "",
  reminderTemplate: "",
};
