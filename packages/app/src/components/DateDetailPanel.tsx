import React, { useMemo, useState } from "react";
import { View, Text, StyleSheet, TouchableOpacity, Linking } from "react-native";
import { Session, Patient, SessionStatus, CancelReason } from "@consientemente/core";
import { formatTime, formatDate } from "../utils/date";
import { BirthdayInfo } from "../utils/birthdays";
import { reminderUrl, sendReminder } from "../utils/reminders";
import { t } from "../i18n";
import { colors, radius, cardShadow } from "../theme";

export interface DayAction {
  label: string;
  onPress: () => void;
  tone?: "default" | "danger";
}

interface DayPlanPanelProps {
  date: Date;
  /** Active sessions plus those cancelled by a holiday/vacation (removed ones are excluded). */
  sessions: Session[];
  patients: Patient[];
  holiday?: string | null;
  /** Vacation badge text, if the day is inside a vacation. */
  vacation?: string | null;
  /** Shown when a national holiday was marked as working day. */
  workingDayNote?: string | null;
  dayActions: DayAction[];
  /** Empty when birthdays are hidden in Settings. */
  birthdays: BirthdayInfo[];
  onAddPatient: (patient: Patient, time?: string) => void;
  onNewSession: () => void;
  onRemovePatient: (session: Session) => void;
  onToggleStatus: (session: Session, status: SessionStatus) => void;
  onReactivate: (session: Session) => void;
  onMarkAttendance: (session: Session, attended: boolean) => void;
  /** Sessions that already have a clinical note. */
  sessionsWithNotes: Set<string>;
  onOpenNote: (session: Session) => void;
  /** SessionType id -> name. */
  typeNames: Record<string, string>;
  onReminderSent: (session: Session) => void;
  onReschedule: (session: Session) => void;
}

export function DateDetailPanel({
  date,
  sessions,
  patients,
  holiday,
  vacation,
  workingDayNote,
  dayActions,
  birthdays,
  onAddPatient,
  onNewSession,
  onRemovePatient,
  onToggleStatus,
  onReactivate,
  onMarkAttendance,
  sessionsWithNotes,
  onOpenNote,
  typeNames,
  onReminderSent,
  onReschedule,
}: DayPlanPanelProps) {
  const [showAddList, setShowAddList] = useState(false);

  const addedPatientIds = useMemo(() => new Set(sessions.map((s) => s.patientId)), [sessions]);

  const otherPatients = useMemo(
    () => patients.filter((p) => p.isActive && !addedPatientIds.has(p.id)),
    [patients, addedPatientIds]
  );

  const getPatientName = (patientId: string) =>
    patients.find((p) => p.id === patientId)?.name ?? t("common.unknown");

  const defaultTime = (patient: Patient) => patient.regularSchedules[0]?.time ?? "09:00";

  const renderStatusChips = (session: Session) => (
    <View style={styles.chipRow}>
      <TouchableOpacity
        style={[styles.chip, session.status === SessionStatus.WAITING_CONFIRMATION && styles.chipActiveWaiting]}
        onPress={() =>
          session.status !== SessionStatus.WAITING_CONFIRMATION &&
          onToggleStatus(session, SessionStatus.WAITING_CONFIRMATION)
        }
      >
        <Text
          style={[
            styles.chipText,
            session.status === SessionStatus.WAITING_CONFIRMATION && styles.chipTextActive,
          ]}
        >
          {t("calendar.waiting")}
        </Text>
      </TouchableOpacity>
      <TouchableOpacity
        style={[styles.chip, session.status === SessionStatus.CONFIRMED && styles.chipActiveConfirmed]}
        onPress={() =>
          session.status !== SessionStatus.CONFIRMED && onToggleStatus(session, SessionStatus.CONFIRMED)
        }
      >
        <Text
          style={[styles.chipText, session.status === SessionStatus.CONFIRMED && styles.chipTextActive]}
        >
          {t("calendar.confirmed")}
        </Text>
      </TouchableOpacity>
    </View>
  );

  // Once a session has started, the professional records attendance instead of confirmation.
  const renderAttendanceChips = (session: Session) => (
    <View style={styles.chipRow}>
      <TouchableOpacity
        style={[styles.chip, session.status === SessionStatus.COMPLETED && styles.chipActiveConfirmed]}
        onPress={() => session.status !== SessionStatus.COMPLETED && onMarkAttendance(session, true)}
      >
        <Text style={[styles.chipText, session.status === SessionStatus.COMPLETED && styles.chipTextActive]}>
          {t("attendance.attended")}
        </Text>
      </TouchableOpacity>
      <TouchableOpacity
        style={[styles.chip, session.status === SessionStatus.NO_SHOW && styles.chipActiveNoShow]}
        onPress={() => session.status !== SessionStatus.NO_SHOW && onMarkAttendance(session, false)}
      >
        <Text style={[styles.chipText, session.status === SessionStatus.NO_SHOW && styles.chipTextActive]}>
          {t("attendance.noShow")}
        </Text>
      </TouchableOpacity>
    </View>
  );
  const hasStarted = (session: Session) => new Date(session.date).getTime() <= Date.now();

  const renderReminder = (session: Session) => {
    const patient = patients.find((p) => p.id === session.patientId);
    const canSend = !!patient && reminderUrl(patient, session) !== null;
    return (
      <TouchableOpacity
        style={[styles.reminderBtn, !canSend && styles.reminderBtnDisabled]}
        onPress={() => {
          if (!patient) return;
          sendReminder(patient, session);
          onReminderSent(session);
        }}
        disabled={!canSend}
      >
        <Text style={[styles.reminderText, !canSend && styles.reminderTextDisabled]}>
          {!canSend
            ? t("reminder.noPhone")
            : session.reminderSentAt
              ? t("reminder.sent", { time: formatTime(new Date(session.reminderSentAt)) })
              : t("reminder.send")}
        </Text>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <Text style={styles.dateTitle}>{formatDate(date)}</Text>
        <TouchableOpacity style={styles.newSessionBtn} onPress={onNewSession}>
          <Text style={styles.newSessionText}>+ {t("session.new")}</Text>
        </TouchableOpacity>
      </View>
      {holiday ? (
        <View style={styles.holidayBadge}>
          <Text style={styles.holidayBadgeText}>
            {t("calendar.holiday")}: {holiday}
          </Text>
        </View>
      ) : null}
      {vacation ? (
        <View style={styles.vacationBadge}>
          <Text style={styles.vacationBadgeText}>{vacation}</Text>
        </View>
      ) : null}
      {workingDayNote ? (
        <View style={styles.workingBadge}>
          <Text style={styles.workingBadgeText}>{workingDayNote}</Text>
        </View>
      ) : null}
      {birthdays.length > 0 && (
        <View style={styles.birthdayBox}>
          <Text style={styles.birthdayTitle}>🎂 {t("birthday.title")}</Text>
          {birthdays.map((b) => (
            <Text key={b.patient.id} style={styles.birthdayItem}>
              {b.patient.name} — {t("birthday.turns", { age: b.turns })}
            </Text>
          ))}
        </View>
      )}
      {dayActions.length > 0 && (
        <View style={styles.dayActionRow}>
          {dayActions.map((a) => (
            <TouchableOpacity
              key={a.label}
              style={[styles.dayActionBtn, a.tone === "danger" && styles.dayActionDanger]}
              onPress={a.onPress}
            >
              <Text style={[styles.dayActionText, a.tone === "danger" && styles.dayActionDangerText]}>{a.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      <Text style={styles.sectionTitle}>{t("calendar.patientsOfDay")} ({sessions.length})</Text>
      {sessions.length === 0 ? (
        <Text style={styles.emptyText}>{t("calendar.noPatientsOfDay")}</Text>
      ) : (
        sessions.map((s) => {
          const cancelled = s.status === SessionStatus.CANCELLED;
          return (
            <View key={s.id} style={[styles.sessionCard, cancelled && styles.sessionCardCancelled]}>
              <View style={styles.sessionHeader}>
                <View style={[styles.sessionInfo, cancelled && styles.cancelledInfo]}>
                  <Text style={[styles.patientName, cancelled && styles.cancelledText]}>{getPatientName(s.patientId)}</Text>
                  <Text style={styles.sessionTime}>
                    {formatTime(new Date(s.date))} · {s.duration}min
                    {s.typeId && typeNames[s.typeId] ? ` · ${typeNames[s.typeId]}` : ""}
                    {cancelled
                      ? ` · ${t(s.cancelReason === CancelReason.VACATION ? "dayOff.cancelledVacation" : "dayOff.cancelledHoliday")}`
                      : ""}
                  </Text>
                </View>
                {cancelled ? (
                  <TouchableOpacity onPress={() => onReactivate(s)} style={styles.removeBtn}>
                    <Text style={styles.reactivateText}>{t("dayOff.reactivate")}</Text>
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity onPress={() => onRemovePatient(s)} style={styles.removeBtn}>
                    <Text style={styles.removeText}>{t("calendar.removePatient")}</Text>
                  </TouchableOpacity>
                )}
              </View>
              {!cancelled && (hasStarted(s) ? renderAttendanceChips(s) : renderStatusChips(s))}
              <View style={styles.cardFooter}>
                {!cancelled && !hasStarted(s) && renderReminder(s)}
                {!cancelled && s.videoLink ? (
                  <TouchableOpacity style={styles.joinBtn} onPress={() => Linking.openURL(s.videoLink)}>
                    <Text style={styles.joinText}>▶ {t("sessionType.join")}</Text>
                  </TouchableOpacity>
                ) : null}
                {!cancelled && !hasStarted(s) && (
                  <TouchableOpacity style={styles.noteBtn} onPress={() => onReschedule(s)}>
                    <Text style={styles.noteBtnText}>{t("week.reschedule")}</Text>
                  </TouchableOpacity>
                )}
                {!cancelled && (
                  <TouchableOpacity style={styles.noteBtn} onPress={() => onOpenNote(s)}>
                    <Text style={styles.noteBtnText}>{sessionsWithNotes.has(s.id) ? t("notes.sessionHasNote") : t("notes.session")}</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          );
        })
      )}

      <TouchableOpacity style={styles.addPatientBtn} onPress={() => setShowAddList((v) => !v)}>
        <Text style={styles.addPatientText}>{t("calendar.addPatient")}</Text>
      </TouchableOpacity>

      {showAddList && otherPatients.length === 0 && (
        <Text style={styles.emptyText}>{t("calendar.noPatientsOfDay")}</Text>
      )}
      {showAddList &&
        otherPatients.map((p) => (
          <View key={p.id} style={styles.suggestCard}>
            <View style={styles.suggestInfo}>
              <Text style={styles.patientName}>{p.name}</Text>
              <Text style={styles.sessionTime}>
                {p.regularSchedules.length > 0
                  ? `${t("patient.weekDay")} ${formatTime(dateFromTime(date, defaultTime(p)))}`
                  : formatTime(dateFromTime(date, defaultTime(p)))}
              </Text>
            </View>
            <TouchableOpacity style={styles.addBtn} onPress={() => onAddPatient(p, defaultTime(p))}>
              <Text style={styles.addBtnText}>+</Text>
            </TouchableOpacity>
          </View>
        ))}
    </View>
  );
}

function dateFromTime(date: Date, time: string): Date {
  const [h, m] = time.split(":").map((n) => parseInt(n, 10));
  const d = new Date(date);
  d.setHours(h || 9, m || 0, 0, 0);
  return d;
}

const styles = StyleSheet.create({
  container: { padding: radius.lg, backgroundColor: colors.surfaceMuted, borderRadius: radius.md, margin: 8 },
  headerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: radius.md },
  dateTitle: { fontSize: 18, fontWeight: "700", color: colors.text },
  newSessionBtn: {
    backgroundColor: colors.primary,
    borderRadius: radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  newSessionText: { color: colors.white, fontSize: 13, fontWeight: "700" },
  holidayBadge: {
    backgroundColor: colors.dangerLight,
    borderRadius: radius.sm,
    paddingHorizontal: radius.md,
    paddingVertical: 6,
    marginBottom: radius.md,
    alignSelf: "flex-start",
  },
  holidayBadgeText: { color: colors.dangerText, fontSize: 13, fontWeight: "600" },
  vacationBadge: {
    backgroundColor: colors.infoLight,
    borderRadius: radius.sm,
    paddingHorizontal: radius.md,
    paddingVertical: 6,
    marginBottom: radius.md,
    alignSelf: "flex-start",
  },
  vacationBadgeText: { color: colors.infoText, fontSize: 13, fontWeight: "600" },
  workingBadge: {
    backgroundColor: colors.successLight,
    borderRadius: radius.sm,
    paddingHorizontal: radius.md,
    paddingVertical: 6,
    marginBottom: radius.md,
    alignSelf: "flex-start",
  },
  workingBadgeText: { color: colors.successText, fontSize: 13, fontWeight: "600" },
  birthdayBox: {
    backgroundColor: colors.warningLight,
    borderRadius: radius.sm,
    paddingHorizontal: radius.md,
    paddingVertical: 8,
    marginBottom: radius.md,
  },
  birthdayTitle: { color: colors.warningText, fontSize: 13, fontWeight: "700" },
  birthdayItem: { color: colors.text, fontSize: 13, marginTop: 2 },
  dayActionRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: radius.md },
  dayActionBtn: {
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: radius.sm,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  dayActionText: { color: colors.primaryDark, fontSize: 12, fontWeight: "700" },
  dayActionDanger: { borderColor: colors.danger },
  dayActionDangerText: { color: colors.dangerText },
  sessionCardCancelled: { backgroundColor: colors.surfaceSoft },
  cancelledInfo: { opacity: 0.6 },
  cancelledText: { textDecorationLine: "line-through" },
  reactivateText: { color: colors.primaryDark, fontSize: 12, fontWeight: "700" },
  sectionTitle: { fontSize: 14, fontWeight: "600", color: colors.textSecondary, marginBottom: 8, marginTop: 8 },
  emptyText: { color: colors.textMuted, fontStyle: "italic", marginBottom: 8 },
  sessionCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.sm,
    padding: radius.md,
    marginBottom: 8,
    ...cardShadow,
  },
  sessionHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  sessionInfo: { flex: 1 },
  patientName: { fontWeight: "600", fontSize: 15, color: colors.text },
  sessionTime: { fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  removeBtn: { paddingHorizontal: 8, paddingVertical: 4 },
  removeText: { color: colors.danger, fontSize: 12, fontWeight: "600" },
  joinBtn: { alignSelf: "flex-start", marginTop: 8, backgroundColor: colors.infoLight, borderRadius: radius.sm, paddingHorizontal: 10, paddingVertical: 5 },
  joinText: { color: colors.infoText, fontSize: 12, fontWeight: "700" },
  cardFooter: { flexDirection: "row", gap: 8, alignItems: "center" },
  noteBtn: {
    alignSelf: "flex-start",
    marginTop: 8,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: radius.sm,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  noteBtnText: { color: colors.primaryDark, fontSize: 12, fontWeight: "700" },
  reminderBtn: {
    alignSelf: "flex-start",
    marginTop: 8,
    backgroundColor: colors.successLight,
    borderRadius: radius.sm,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  reminderBtnDisabled: { backgroundColor: colors.surfaceMuted },
  reminderText: { color: colors.successText, fontSize: 12, fontWeight: "700" },
  reminderTextDisabled: { color: colors.textMuted },
  chipRow: { flexDirection: "row", gap: 8, marginTop: 10 },
  chip: {
    flex: 1,
    paddingVertical: 6,
    borderRadius: 6,
    alignItems: "center",
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipActiveWaiting: { backgroundColor: colors.warningLight, borderColor: colors.warning },
  chipActiveConfirmed: { backgroundColor: colors.successLight, borderColor: colors.success },
  chipActiveNoShow: { backgroundColor: colors.dangerLight, borderColor: colors.danger },
  chipText: { fontSize: 12, fontWeight: "600", color: colors.textSecondary },
  chipTextActive: { color: colors.text },
  suggestCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.surface,
    borderRadius: radius.sm,
    padding: radius.md,
    marginBottom: 6,
  },
  suggestInfo: { flex: 1 },
  addBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  addBtnText: { color: colors.white, fontSize: 20, fontWeight: "700", lineHeight: 22 },
  addPatientBtn: {
    backgroundColor: colors.primaryLight,
    borderRadius: radius.sm,
    paddingVertical: 10,
    alignItems: "center",
    marginTop: 8,
  },
  addPatientText: { color: colors.primaryDark, fontSize: 14, fontWeight: "700" },
});