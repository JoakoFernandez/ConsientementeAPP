import { Linking } from "react-native";
import { Patient, Session, renderReminderTemplate, toWhatsAppNumber } from "@consientemente/core";
import { t } from "../i18n";
import { useClinicStore } from "../stores/clinicStore";
import { formatDate, formatTime } from "./date";

/** The practice's template, or the default text of the current language. */
export function reminderTemplate(): string {
  return useClinicStore.getState().profile?.reminderTemplate || t("reminder.message");
}

export function reminderText(patient: Patient, session: Session, template = reminderTemplate()): string {
  const profile = useClinicStore.getState().profile;
  const date = new Date(session.date);
  return renderReminderTemplate(template, {
    nombre: patient.name.split(" ")[0],
    fecha: formatDate(date),
    hora: formatTime(date),
    profesional: profile?.psychologistName || profile?.clinicName || "",
    enlace: session.videoLink ?? "",
  });
}

/** wa.me link with the reminder text for a session, or null when the patient has no valid phone. */
export function reminderUrl(patient: Patient, session: Session): string | null {
  const number = toWhatsAppNumber(patient.phone ?? "");
  if (!number) return null;
  return `https://wa.me/${number}?text=${encodeURIComponent(reminderText(patient, session))}`;
}

export function sendReminder(patient: Patient, session: Session): void {
  const url = reminderUrl(patient, session);
  if (url) Linking.openURL(url);
}
