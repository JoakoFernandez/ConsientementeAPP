import React, { useCallback, useState } from "react";
import { View, Text, StyleSheet, ScrollView } from "react-native";
import { useFocusEffect } from "expo-router";
import { Session } from "@consientemente/core";
import { useSessionStore } from "../../src/stores/sessionStore";
import { usePatientStore } from "../../src/stores/patientStore";
import { useClinicStore } from "../../src/stores/clinicStore";
import { isActiveSession } from "../../src/utils/dayOff";
import { ensureRegularSessions } from "../../src/utils/regularSessions";
import { reminderUrl, sendReminder } from "../../src/utils/reminders";
import { formatLongDay, formatTime, getDayRange, isSameDay } from "../../src/utils/date";
import { attempt } from "../../src/utils/errors";
import { t } from "../../src/i18n";
import { colors, radius, type } from "../../src/theme";
import { Button } from "../../src/components/ui/Button";
import { Segmented } from "../../src/components/ui/Segmented";
import { Spinner } from "../../src/components/ui/Spinner";

const DAY_OFFSETS = [
  { value: 0, label: "reminder.today" },
  { value: 1, label: "reminder.tomorrow" },
  { value: 2, label: "reminder.dayAfter" },
];

export default function Reminders() {
  const { sessions, loading, loadByRange, markReminderSent } = useSessionStore();
  const { patients, load: loadPatients } = usePatientStore();
  const loadProfile = useClinicStore((s) => s.load);
  const [offset, setOffset] = useState(1);

  const today = new Date();
  const day = new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset);

  // Reload on focus: the session store is shared with the calendar and patient screens.
  // Regular patients of that day are created first, so they show up without opening the calendar.
  useFocusEffect(
    useCallback(() => {
      const now = new Date();
      const target = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
      const { from, to } = getDayRange(target);
      ensureRegularSessions(target)
        .catch((e) => console.error("ensureRegularSessions:", e))
        .then(() => loadByRange(from, to));
      loadPatients();
      loadProfile();
    }, [offset])
  );

  const daySessions = sessions
    .filter((s) => isActiveSession(s) && isSameDay(new Date(s.date), day))
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  const pending = daySessions.filter((s) => !s.reminderSentAt).length;

  async function send(session: Session) {
    const patient = patients.find((p) => p.id === session.patientId);
    if (!patient) return;
    sendReminder(patient, session);
    await attempt(() => markReminderSent(session.id), t("feedback.reminderOpened", { name: patient.name }));
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Segmented value={offset} onChange={setOffset} options={DAY_OFFSETS.map((d) => ({ value: d.value, label: t(d.label) }))} />

      <View>
        <Text style={styles.dayTitle}>{formatLongDay(day)}</Text>
        <Text style={styles.help}>{daySessions.length ? t("reminder.pending", { count: pending }) : ""}</Text>
      </View>

      {loading && daySessions.length === 0 ? (
        <Spinner />
      ) : daySessions.length === 0 ? (
        <Text style={styles.empty}>{t("reminder.noSessions")}</Text>
      ) : (
        <View style={styles.list}>
          {daySessions.map((s, i) => {
            const patient = patients.find((p) => p.id === s.patientId);
            const canSend = !!patient && reminderUrl(patient, s) !== null;
            return (
              <View key={s.id} style={[styles.row, i > 0 && styles.divider]}>
                <Text style={styles.time}>{formatTime(new Date(s.date))}</Text>
                <View style={styles.flex}>
                  <Text style={styles.name}>{patient?.name ?? t("common.unknown")}</Text>
                  <Text style={styles.detail}>
                    {patient?.phone || t("reminder.noPhone")}
                    {s.reminderSentAt ? ` · ${t("reminder.sent", { time: formatTime(new Date(s.reminderSentAt)) })}` : ""}
                  </Text>
                </View>
                <Button
                  size="sm"
                  variant={s.reminderSentAt ? "ghost" : "primary"}
                  icon="message-circle"
                  disabled={!canSend}
                  label={!canSend ? t("reminder.noPhone") : s.reminderSentAt ? t("reminder.resend") : t("reminder.send")}
                  onPress={() => send(s)}
                />
              </View>
            );
          })}
        </View>
      )}

      <Text style={styles.help}>{t("reminder.screenText")}</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: 24, gap: 16, maxWidth: 760, width: "100%", alignSelf: "center" },
  flex: { flex: 1 },
  dayTitle: { ...type.title, color: colors.text },
  help: { fontSize: 13, color: colors.textSecondary, lineHeight: 19, marginTop: 2 },
  empty: { fontSize: 14, color: colors.textSecondary },
  list: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border },
  row: { flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 12, paddingHorizontal: 16 },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  time: { width: 48, fontSize: 15, fontWeight: "600", color: colors.text, fontVariant: ["tabular-nums"] },
  name: { fontSize: 15, fontWeight: "500", color: colors.text },
  detail: { fontSize: 13, color: colors.textSecondary, marginTop: 2 },
});
