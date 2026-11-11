import React, { useCallback, useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet, ScrollView } from "react-native";
import { useFocusEffect } from "expo-router";
import { Session } from "@consientemente/core";
import { useSessionStore } from "../../src/stores/sessionStore";
import { usePatientStore } from "../../src/stores/patientStore";
import { useClinicStore } from "../../src/stores/clinicStore";
import { isActiveSession } from "../../src/utils/dayOff";
import { reminderUrl, sendReminder } from "../../src/utils/reminders";
import { formatDate, formatTime, getDayRange } from "../../src/utils/date";
import { t } from "../../src/i18n";
import { colors, radius, cardShadow } from "../../src/theme";

const DAY_OFFSETS = [
  { offset: 0, label: "reminder.today" },
  { offset: 1, label: "reminder.tomorrow" },
  { offset: 2, label: "reminder.dayAfter" },
];

export default function Reminders() {
  const { sessions, loadByRange, markReminderSent } = useSessionStore();
  const { patients, load: loadPatients } = usePatientStore();
  const loadProfile = useClinicStore((s) => s.load);
  const [offset, setOffset] = useState(1);

  const day = new Date();
  day.setDate(day.getDate() + offset);

  // Reload on focus: the session store is shared with the calendar and patient screens.
  useFocusEffect(
    useCallback(() => {
      const d = new Date();
      d.setDate(d.getDate() + offset);
      const { from, to } = getDayRange(d);
      loadByRange(from, to);
      loadPatients();
      loadProfile();
    }, [offset])
  );

  const daySessions = sessions
    .filter((s) => isActiveSession(s) && new Date(s.date).toDateString() === day.toDateString())
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  const pending = daySessions.filter((s) => !s.reminderSentAt).length;

  async function send(session: Session) {
    const patient = patients.find((p) => p.id === session.patientId);
    if (!patient) return;
    sendReminder(patient, session);
    await markReminderSent(session.id);
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.help}>{t("reminder.screenText")}</Text>
      <View style={styles.dayRow}>
        {DAY_OFFSETS.map((d) => (
          <TouchableOpacity key={d.offset} style={[styles.dayBtn, offset === d.offset && styles.dayBtnActive]} onPress={() => setOffset(d.offset)}>
            <Text style={[styles.dayText, offset === d.offset && styles.dayTextActive]}>{t(d.label)}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <Text style={styles.dayTitle}>
        {formatDate(day)} · {t("reminder.pending", { count: pending })}
      </Text>

      {daySessions.length === 0 && <Text style={styles.empty}>{t("reminder.noSessions")}</Text>}
      {daySessions.map((s) => {
        const patient = patients.find((p) => p.id === s.patientId);
        const canSend = !!patient && reminderUrl(patient, s) !== null;
        return (
          <View key={s.id} style={styles.card}>
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{patient?.name ?? t("common.unknown")}</Text>
              <Text style={styles.detail}>
                {formatTime(new Date(s.date))} · {s.duration}min{patient?.phone ? ` · ${patient.phone}` : ""}
              </Text>
              {s.reminderSentAt && (
                <Text style={styles.sent}>{t("reminder.sent", { time: formatTime(new Date(s.reminderSentAt)) })}</Text>
              )}
            </View>
            <TouchableOpacity
              style={[styles.sendBtn, !canSend && styles.sendBtnDisabled, !!s.reminderSentAt && styles.resendBtn]}
              onPress={() => send(s)}
              disabled={!canSend}
            >
              <Text style={[styles.sendText, !canSend && styles.sendTextDisabled, !!s.reminderSentAt && styles.resendText]}>
                {!canSend ? t("reminder.noPhone") : s.reminderSentAt ? t("reminder.resend") : t("reminder.send")}
              </Text>
            </TouchableOpacity>
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: radius.md, maxWidth: 760, width: "100%", alignSelf: "center" },
  help: { fontSize: 13, color: colors.textSecondary, marginBottom: radius.md, lineHeight: 19 },
  dayRow: { flexDirection: "row", gap: 8, marginBottom: radius.md },
  dayBtn: { flex: 1, paddingVertical: 10, borderRadius: radius.sm, backgroundColor: colors.surfaceMuted, alignItems: "center" },
  dayBtnActive: { backgroundColor: colors.primary },
  dayText: { fontSize: 14, fontWeight: "600", color: colors.textSecondary },
  dayTextActive: { color: colors.white },
  dayTitle: { fontSize: 15, fontWeight: "700", color: colors.text, marginBottom: 8 },
  empty: { color: colors.textMuted, fontStyle: "italic" },
  card: {
    flexDirection: "row", alignItems: "center", backgroundColor: colors.surface, borderRadius: radius.md,
    padding: radius.md, marginBottom: 8, ...cardShadow,
  },
  name: { fontSize: 15, fontWeight: "700", color: colors.text },
  detail: { fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  sent: { fontSize: 12, color: colors.successText, fontWeight: "700", marginTop: 4 },
  sendBtn: { backgroundColor: colors.success, borderRadius: radius.sm, paddingHorizontal: 14, paddingVertical: 8 },
  sendBtnDisabled: { backgroundColor: colors.surfaceMuted },
  resendBtn: { backgroundColor: colors.successLight },
  sendText: { color: colors.white, fontWeight: "700", fontSize: 13 },
  sendTextDisabled: { color: colors.textMuted },
  resendText: { color: colors.successText },
});
