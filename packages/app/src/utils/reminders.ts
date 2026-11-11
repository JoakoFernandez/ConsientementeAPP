import { Linking } from "react-native";
import { Patient, Session, toWhatsAppNumber } from "@consientemente/core";
import { t } from "../i18n";
import { useClinicStore } from "../stores/clinicStore";
import { formatDate, formatTime } from "./date";

/** wa.me link with the reminder text for a session, or null when the patient has no valid phone. */
export function reminderUrl(patient: Patient, session: Session): string | null {
  const number = toWhatsAppNumber(patient.phone ?? "");
  if (!number) return null;
  const profile = useClinicStore.getState().profile;
  const date = new Date(session.date);
  const message = t("reminder.message", {
    name: patient.name.split(" ")[0],
    date: formatDate(date),
    time: formatTime(date),
    professional: profile?.psychologistName || profile?.clinicName || "",
  });
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}

export function sendReminder(patient: Patient, session: Session): void {
  const url = reminderUrl(patient, session);
  if (url) Linking.openURL(url);
}
