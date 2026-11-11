import React, { useCallback, useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, ActivityIndicator } from "react-native";
import { useRouter, useFocusEffect } from "expo-router";
import { GetDashboardData, DashboardData } from "@consientemente/core";
import { isActiveSession } from "../../src/utils/dayOff";
import { getDayRange } from "../../src/utils/date";
import { createPaymentRepository, createSessionRepository } from "../../src/adapters/repositoryFactory";
import { useClinicStore } from "../../src/stores/clinicStore";
import { usePatientStore } from "../../src/stores/patientStore";
import { useSettingsStore } from "../../src/stores/settingsStore";
import { upcomingBirthdays } from "../../src/utils/birthdays";
import { isBackupSupported } from "../../src/utils/backup";
import { formatDate, isSameDay } from "../../src/utils/date";
import { formatCurrency } from "../../src/utils/formatters";
import { t } from "../../src/i18n";
import { colors, radius, cardShadow } from "../../src/theme";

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

  // Reload every time the screen gains focus so counters reflect changes made elsewhere.
  useFocusEffect(
    useCallback(() => {
      dashboardUseCase.execute().then(setData);
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      const { from, to } = getDayRange(tomorrow);
      sessionRepo.findByDateRange(from, to).then((list) => setTomorrowPending(list.filter((s) => isActiveSession(s) && !s.reminderSentAt).length));
      loadPatients();
    }, [])
  );

  if (!data) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <ScrollView style={styles.container}>
      <View style={styles.welcome}>
        <Text style={styles.welcomeTitle}>{profile?.clinicName || t("dashboard.welcome")}</Text>
        {profile?.psychologistName ? (
          <Text style={styles.welcomeSubtitle}>{profile.psychologistName}</Text>
        ) : null}
      </View>

      <View style={styles.statsRow}>
        <View style={[styles.statCard, { backgroundColor: colors.primaryLight }]}>
          <Text style={styles.statNumber}>{data.todaySessionsCount}</Text>
          <Text style={styles.statLabel}>{t("dashboard.todaySessions")}</Text>
        </View>
        <View style={[styles.statCard, { backgroundColor: colors.warningLight }]}>
          <Text style={styles.statNumber}>{data.pendingPaymentsCount}</Text>
          <Text style={styles.statLabel}>{t("dashboard.pendingPayments")}</Text>
        </View>
        <View style={[styles.statCard, { backgroundColor: colors.successLight }]}>
          <Text style={styles.statNumber}>{formatCurrency(data.totalCollectedToday)}</Text>
          <Text style={styles.statLabel}>{t("dashboard.collectedToday")}</Text>
        </View>
      </View>

      {needsBackup && (
        <TouchableOpacity style={styles.backupCard} onPress={() => router.push("/(drawer)/settings")} activeOpacity={0.85}>
          <Text style={styles.backupTitle}>{t("backup.nudgeTitle")}</Text>
          <Text style={styles.backupText}>
            {daysSinceBackup === null ? t("backup.nudgeNever") : t("backup.nudgeOld", { days: daysSinceBackup })}
          </Text>
          <Text style={styles.backupAction}>{t("backup.nudgeAction")} →</Text>
        </TouchableOpacity>
      )}

      {showBirthdays && (
        <View style={styles.birthdayCard}>
          <Text style={styles.birthdayTitle}>🎂 {t("birthday.weekTitle")}</Text>
          {upcomingBirthdays(patients, new Date()).length === 0 ? (
            <Text style={styles.birthdayEmpty}>{t("birthday.none")}</Text>
          ) : (
            upcomingBirthdays(patients, new Date()).map((b) => (
              <Text key={b.patient.id} style={styles.birthdayItem}>
                {isSameDay(b.date, new Date()) ? `${t("birthday.today")} ` : `${formatDate(b.date)} · `}
                {b.patient.name} — {t("birthday.turns", { age: b.turns })}
              </Text>
            ))
          )}
        </View>
      )}

      <Text style={styles.sectionTitle}>{t("dashboard.quickActions")}</Text>
      <View style={styles.grid}>
        <ActionButton icon="+" label={t("dashboard.newPatient")} onPress={() => router.push("/(drawer)/patients/new")} />
        <ActionButton icon="$" label={t("dashboard.registerPayment")} onPress={() => router.push("/(drawer)/payments")} />
        <ActionButton icon="{" label={t("dashboard.viewCalendar")} onPress={() => router.push("/(drawer)/calendar")} />
        <ActionButton icon="P" label={t("dashboard.patients")} onPress={() => router.push("/(drawer)/patients")} />
        <ActionButton icon="G" label={t("dashboard.payments")} onPress={() => router.push("/(drawer)/payments")} />
        <ActionButton icon="S" label={t("dashboard.reports")} onPress={() => router.push("/(drawer)/reports")} />
        <ActionButton icon="✉" label={t("reminder.dashboardAction", { count: tomorrowPending })} onPress={() => router.push("/(drawer)/reminders")} />
      </View>
    </ScrollView>
  );
}

function ActionButton({ icon, label, onPress }: { icon: string; label: string; onPress: () => void }) {
  return (
    <TouchableOpacity style={styles.actionBtn} onPress={onPress} activeOpacity={0.85}>
      <View style={styles.actionIconWrap}>
        <Text style={styles.actionIcon}>{icon}</Text>
      </View>
      <Text style={styles.actionLabel}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  center: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: colors.background },
  welcome: { padding: radius.lg, paddingBottom: 4 },
  welcomeTitle: { fontSize: 24, fontWeight: "800", color: colors.text },
  welcomeSubtitle: { fontSize: 14, color: colors.textSecondary, marginTop: 2 },
  statsRow: { flexDirection: "row", padding: radius.md, gap: 8 },
  statCard: { flex: 1, borderRadius: radius.md, padding: radius.lg, alignItems: "center", ...cardShadow },
  statNumber: { fontSize: 20, fontWeight: "700", color: colors.text },
  statLabel: { fontSize: 11, color: colors.textSecondary, marginTop: 4, textAlign: "center" },
  backupCard: {
    backgroundColor: colors.infoLight, borderRadius: radius.md, padding: radius.lg, marginHorizontal: radius.md,
    marginBottom: 8, borderLeftWidth: 4, borderLeftColor: colors.info,
  },
  backupTitle: { fontSize: 15, fontWeight: "700", color: colors.infoText },
  backupText: { fontSize: 13, color: colors.text, marginTop: 4 },
  backupAction: { fontSize: 13, fontWeight: "700", color: colors.infoText, marginTop: 6 },
  birthdayCard: {
    backgroundColor: colors.surface, borderRadius: radius.md, padding: radius.lg, marginHorizontal: radius.md,
    marginBottom: 8, borderLeftWidth: 4, borderLeftColor: colors.warning, ...cardShadow,
  },
  birthdayTitle: { fontSize: 15, fontWeight: "700", color: colors.text, marginBottom: 6 },
  birthdayEmpty: { fontSize: 13, color: colors.textMuted, fontStyle: "italic" },
  birthdayItem: { fontSize: 14, color: colors.text, marginTop: 2 },
  sectionTitle: { fontSize: 16, fontWeight: "700", color: colors.text, marginLeft: radius.lg, marginTop: 8, marginBottom: 8 },
  grid: { flexDirection: "row", flexWrap: "wrap", paddingHorizontal: radius.md, gap: 10, marginBottom: 20 },
  actionBtn: {
    width: "31%", backgroundColor: colors.surface, borderRadius: radius.md, padding: radius.lg, alignItems: "center", ...cardShadow,
  },
  actionIconWrap: {
    width: 40, height: 40, borderRadius: 20, backgroundColor: colors.primarySoft,
    justifyContent: "center", alignItems: "center", marginBottom: 6,
  },
  actionIcon: { fontSize: 18, color: colors.primary, fontWeight: "700" },
  actionLabel: { fontSize: 11, color: colors.textSecondary, textAlign: "center" },
});