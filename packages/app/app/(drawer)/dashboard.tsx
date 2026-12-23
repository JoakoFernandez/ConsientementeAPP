import React, { useCallback, useState } from "react";
import { View, Text, Pressable, StyleSheet, ScrollView } from "react-native";
import { useRouter, useFocusEffect } from "expo-router";
import { GetDashboardData, DashboardData, Session } from "@consientemente/core";
import { isActiveSession } from "../../src/utils/dayOff";
import { formatLongDay, formatTime, getDayRange, isSameDay, formatDate } from "../../src/utils/date";
import { ensureRegularSessions } from "../../src/utils/regularSessions";
import { createPaymentRepository, createSessionRepository } from "../../src/adapters/repositoryFactory";
import { useClinicStore } from "../../src/stores/clinicStore";
import { usePatientStore } from "../../src/stores/patientStore";
import { useCalendarStore } from "../../src/stores/calendarStore";
import { useSettingsStore } from "../../src/stores/settingsStore";
import { upcomingBirthdays } from "../../src/utils/birthdays";
import { isBackupSupported } from "../../src/utils/backup";
import { formatCurrency, getStatusLabel } from "../../src/utils/formatters";
import { t } from "../../src/i18n";
import { colors, radius, type } from "../../src/theme";
import { Badge, statusTone } from "../../src/components/ui/Badge";
import { Button } from "../../src/components/ui/Button";
import { Icon, IconName } from "../../src/components/ui/Icon";
import { LoadingScreen } from "../../src/components/ui/Spinner";

const sessionRepo = createSessionRepository();
const dashboardUseCase = new GetDashboardData(createPaymentRepository(), sessionRepo);

export default function Dashboard() {
  const router = useRouter();
  const { profile } = useClinicStore();
  const { patients, load: loadPatients } = usePatientStore();
  const showBirthdays = useSettingsStore((s) => s.showBirthdays);
  const lastBackupAt = useSettingsStore((s) => s.lastBackupAt);
  const daysSinceBackup = lastBackupAt ? Math.floor((Date.now() - new Date(lastBackupAt).getTime()) / 86400000) : null;
  const needsBackup = isBackupSupported() && (daysSinceBackup === null || daysSinceBackup >= 7);
  const [data, setData] = useState<DashboardData | null>(null);
  const [tomorrowPending, setTomorrowPending] = useState(0);
  const [failed, setFailed] = useState(false);

  // Reload every time the screen gains focus so counters reflect changes made elsewhere. Today's and
  // tomorrow's regular sessions are created first, so they count without opening the calendar.
  useFocusEffect(
    useCallback(() => {
      const today = new Date();
      const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
      (async () => {
        try {
          await Promise.all([ensureRegularSessions(today), ensureRegularSessions(tomorrow), loadPatients()]);
          const { from, to } = getDayRange(tomorrow);
          const [dashboard, nextDay] = await Promise.all([dashboardUseCase.execute(), sessionRepo.findByDateRange(from, to)]);
          setData(dashboard);
          setTomorrowPending(nextDay.filter((s) => isActiveSession(s) && !s.reminderSentAt).length);
          setFailed(false);
        } catch (e) {
          console.error("dashboard:", e);
          setFailed(true);
        }
      })();
    }, [])
  );

  if (!data) {
    if (failed) return <View style={styles.center}><Text style={styles.muted}>{t("errors.generic")}</Text></View>;
    return <LoadingScreen />;
  }

  const nameOf = (id: string) => patients.find((p) => p.id === id)?.name ?? t("common.unknown");
  const birthdays = showBirthdays ? upcomingBirthdays(patients, new Date()) : [];
  const openDay = (date: Date) => {
    useCalendarStore.getState().setSelectedDate(date);
    router.push("/(drawer)/calendar");
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View>
        <Text style={styles.date}>{formatLongDay(new Date())}</Text>
        {profile?.psychologistName ? <Text style={styles.subtitle}>{profile.psychologistName}</Text> : null}
      </View>

      <View style={styles.summary}>
        <Summary label={t("dashboard.todaySessions")} value={String(data.todaySessionsCount)} onPress={() => openDay(new Date())} />
        <Summary
          label={t("dashboard.toCollect")}
          value={formatCurrency(data.pendingTotal)}
          detail={t("dashboard.pendingCount", { count: data.pendingPaymentsCount })}
          onPress={() => router.push("/(drawer)/payments")}
        />
        <Summary label={t("dashboard.collectedToday")} value={formatCurrency(data.totalCollectedToday)} onPress={() => router.push("/(drawer)/reports")} />
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>{t("dashboard.agenda")}</Text>
          <Button size="sm" variant="ghost" label={t("dashboard.openCalendar")} icon="calendar" onPress={() => openDay(new Date())} />
        </View>
        {data.todaySessions.length === 0 ? (
          <Text style={styles.muted}>{t("dashboard.noSessionsToday")}</Text>
        ) : (
          <View style={styles.list}>
            {data.todaySessions.map((s: Session, i) => (
              <Pressable
                key={s.id}
                onPress={() => router.push({ pathname: "/(drawer)/patients/[id]", params: { id: s.patientId } })}
                style={({ hovered }: any) => [styles.row, i > 0 && styles.rowDivider, hovered && styles.rowHover]}
              >
                <Text style={styles.time}>{formatTime(new Date(s.date))}</Text>
                <Text style={styles.name} numberOfLines={1}>{nameOf(s.patientId)}</Text>
                <Badge tone={statusTone(s.status)} label={getStatusLabel(s.status)} />
              </Pressable>
            ))}
          </View>
        )}
      </View>

      {(needsBackup || birthdays.length > 0 || tomorrowPending > 0) && (
        <View style={styles.notices}>
          {tomorrowPending > 0 && (
            <Notice icon="message-circle" text={t("reminder.tomorrowCount", { count: tomorrowPending })} action={t("dashboard.send")} onPress={() => router.push("/(drawer)/reminders")} />
          )}
          {birthdays.length > 0 && (
            <Notice
              icon="gift"
              text={`${t("birthday.title")}: ${birthdays
                .map((b) => `${b.patient.name} (${isSameDay(b.date, new Date()) ? t("birthday.today") : formatDate(b.date).replace(/ de \d{4}$/, "")}, ${t("birthday.turns", { age: b.turns })})`)
                .join(" · ")}`}
            />
          )}
          {needsBackup && (
            <Notice
              icon="shield"
              tone="warning"
              text={daysSinceBackup === null ? t("backup.nudgeNever") : t("backup.nudgeOld", { days: daysSinceBackup })}
              action={t("backup.nudgeAction")}
              onPress={() => router.push("/(drawer)/settings")}
            />
          )}
        </View>
      )}
    </ScrollView>
  );
}

function Summary({ label, value, detail, onPress }: { label: string; value: string; detail?: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ hovered }: any) => [styles.summaryItem, hovered && styles.rowHover]}>
      <Text style={styles.summaryLabel}>{label}</Text>
      <Text style={styles.summaryValue}>{value}</Text>
      {detail ? <Text style={styles.summaryDetail}>{detail}</Text> : null}
    </Pressable>
  );
}

function Notice({ icon, text, action, onPress, tone }: { icon: IconName; text: string; action?: string; onPress?: () => void; tone?: "warning" }) {
  const fg = tone === "warning" ? colors.warningText : colors.textSecondary;
  return (
    <View style={styles.notice}>
      <Icon name={icon} size={16} color={fg} />
      <Text style={[styles.noticeText, tone === "warning" && { color: colors.warningText }]}>{text}</Text>
      {action && onPress ? <Button size="sm" variant="ghost" label={action} onPress={onPress} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: 24, gap: 28, maxWidth: 880, width: "100%", alignSelf: "center" },
  center: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: colors.background },
  date: { ...type.display, color: colors.text },
  subtitle: { fontSize: 14, color: colors.textSecondary, marginTop: 2 },
  summary: {
    flexDirection: "row", flexWrap: "wrap", borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.border,
  },
  summaryItem: { flexGrow: 1, flexBasis: 180, paddingVertical: 14, paddingHorizontal: 4, borderRadius: radius.md },
  summaryLabel: { fontSize: 13, color: colors.textSecondary },
  summaryValue: { fontSize: 20, fontWeight: "600", color: colors.text, marginTop: 2, fontVariant: ["tabular-nums"] },
  summaryDetail: { fontSize: 12, color: colors.textMuted, marginTop: 1 },
  section: { gap: 10 },
  sectionHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  sectionTitle: { ...type.heading, color: colors.text },
  list: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border },
  row: { flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 12, paddingHorizontal: 16 },
  rowDivider: { borderTopWidth: 1, borderTopColor: colors.border },
  rowHover: { backgroundColor: colors.surfaceMuted },
  time: { width: 48, fontSize: 15, fontWeight: "600", color: colors.text, fontVariant: ["tabular-nums"] },
  name: { flex: 1, fontSize: 15, color: colors.text },
  muted: { fontSize: 14, color: colors.textSecondary },
  notices: { gap: 4 },
  notice: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 36 },
  noticeText: { flex: 1, fontSize: 14, color: colors.textSecondary },
});
