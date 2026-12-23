import React, { useMemo, useState } from "react";
import { View, Text, StyleSheet, Linking, TextInput } from "react-native";
import { Session, Patient, SessionStatus, CancelReason } from "@consientemente/core";
import { formatTime, formatLongDay } from "../utils/date";
import { BirthdayInfo } from "../utils/birthdays";
import { reminderUrl, sendReminder } from "../utils/reminders";
import { getWeekDayLabel } from "../utils/formatters";
import { t } from "../i18n";
import { colors, radius, type } from "../theme";
import { Button } from "./ui/Button";
import { Segmented } from "./ui/Segmented";
import { Icon, IconName } from "./ui/Icon";
import { Badge } from "./ui/Badge";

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
  /** Vacation note, if the day is inside a vacation. */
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

const hasStarted = (session: Session) => new Date(session.date).getTime() <= Date.now();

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
  const [query, setQuery] = useState("");

  const addedPatientIds = useMemo(() => new Set(sessions.map((s) => s.patientId)), [sessions]);
  const otherPatients = useMemo(
    () =>
      patients.filter(
        (p) => p.isActive && !addedPatientIds.has(p.id) && p.name.toLowerCase().includes(query.trim().toLowerCase())
      ),
    [patients, addedPatientIds, query]
  );
  const patientOf = (id: string) => patients.find((p) => p.id === id);

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <Text style={styles.dateTitle}>{formatLongDay(date)}</Text>
        <Button size="sm" icon="plus" label={t("session.new")} onPress={onNewSession} testID="day-new-session" />
      </View>

      {(holiday || vacation || workingDayNote || birthdays.length > 0) && (
        <View style={styles.notes}>
          {holiday ? <DayNote icon="flag" tone="danger" text={`${t("calendar.holiday")}: ${holiday}`} /> : null}
          {vacation ? <DayNote icon="sun" tone="info" text={vacation} /> : null}
          {workingDayNote ? <DayNote icon="briefcase" tone="neutral" text={workingDayNote} /> : null}
          {birthdays.map((b) => (
            <DayNote key={b.patient.id} icon="gift" tone="success" text={`${b.patient.name} · ${t("birthday.turns", { age: b.turns })}`} />
          ))}
        </View>
      )}

      {dayActions.length > 0 && (
        <View style={styles.dayActionRow}>
          {dayActions.map((a) => (
            <Button key={a.label} size="sm" variant={a.tone === "danger" ? "secondary" : "ghost"} label={a.label} onPress={a.onPress} />
          ))}
        </View>
      )}

      <Text style={styles.sectionTitle}>
        {t("calendar.patientsOfDay")} · {sessions.filter((s) => s.status !== SessionStatus.CANCELLED).length}
      </Text>
      {sessions.length === 0 ? (
        <Text style={styles.emptyText}>{t("calendar.noPatientsOfDay")}</Text>
      ) : (
        <View style={styles.list}>
          {sessions.map((s, i) => (
            <SessionRow
              key={s.id}
              session={s}
              first={i === 0}
              patient={patientOf(s.patientId)}
              typeName={s.typeId ? typeNames[s.typeId] : undefined}
              hasNote={sessionsWithNotes.has(s.id)}
              onRemove={() => onRemovePatient(s)}
              onToggleStatus={(status) => onToggleStatus(s, status)}
              onReactivate={() => onReactivate(s)}
              onAttendance={(attended) => onMarkAttendance(s, attended)}
              onNote={() => onOpenNote(s)}
              onReminder={() => {
                const p = patientOf(s.patientId);
                if (!p) return;
                sendReminder(p, s);
                onReminderSent(s);
              }}
              onReschedule={() => onReschedule(s)}
            />
          ))}
        </View>
      )}

      <Button
        variant="ghost"
        size="sm"
        icon={showAddList ? "chevron-up" : "user-plus"}
        label={t("calendar.addPatient")}
        onPress={() => setShowAddList((v) => !v)}
        style={styles.addToggle}
      />
      {showAddList && (
        <View style={styles.addPanel}>
          <TextInput
            style={styles.search}
            placeholder={t("common.search")}
            value={query}
            onChangeText={setQuery}
            accessibilityLabel={t("common.search")}
          />
          {otherPatients.length === 0 ? (
            <Text style={styles.emptyText}>{t("calendar.allPatientsAdded")}</Text>
          ) : (
            otherPatients.map((p) => {
              const time = p.regularSchedules[0]?.time ?? "09:00";
              return (
                <View key={p.id} style={styles.suggestRow}>
                  <View style={styles.flex}>
                    <Text style={styles.name}>{p.name}</Text>
                    <Text style={styles.meta}>
                      {p.regularSchedules.length > 0
                        ? p.regularSchedules.map((sc) => `${getWeekDayLabel(sc.weekDay)} ${sc.time}`).join(" · ")
                        : t("calendar.noFixedSchedule")}
                    </Text>
                  </View>
                  <Button size="sm" variant="secondary" icon="plus" label={time} onPress={() => onAddPatient(p, time)} />
                </View>
              );
            })
          )}
        </View>
      )}
    </View>
  );
}

function DayNote({ icon, text, tone }: { icon: IconName; text: string; tone: "danger" | "info" | "neutral" | "success" }) {
  const fg = { danger: colors.dangerText, info: colors.infoText, neutral: colors.textSecondary, success: colors.successText }[tone];
  return (
    <View style={styles.dayNote}>
      <Icon name={icon} size={14} color={fg} />
      <Text style={[styles.dayNoteText, { color: fg }]}>{text}</Text>
    </View>
  );
}

interface SessionRowProps {
  session: Session;
  first: boolean;
  patient?: Patient;
  typeName?: string;
  hasNote: boolean;
  onRemove: () => void;
  onToggleStatus: (status: SessionStatus) => void;
  onReactivate: () => void;
  onAttendance: (attended: boolean) => void;
  onNote: () => void;
  onReminder: () => void;
  onReschedule: () => void;
}

function SessionRow({ session: s, first, patient, typeName, hasNote, ...on }: SessionRowProps) {
  const cancelled = s.status === SessionStatus.CANCELLED;
  const started = hasStarted(s);
  const canRemind = !!patient && reminderUrl(patient, s) !== null;
  const meta = [`${s.duration} min`, typeName].filter(Boolean).join(" · ");

  return (
    <View style={[styles.row, !first && styles.rowDivider]}>
      <Text style={[styles.time, cancelled && styles.muted]}>
        {formatTime(new Date(s.date))}
      </Text>
      <View style={styles.flex}>
        <View style={styles.nameLine}>
          <Text style={[styles.name, cancelled && styles.cancelledName]} numberOfLines={1}>
            {patient?.name ?? t("common.unknown")}
          </Text>
          {cancelled && (
            <Badge tone="neutral" label={t(s.cancelReason === CancelReason.VACATION ? "dayOff.cancelledVacation" : "dayOff.cancelledHoliday")} />
          )}
        </View>
        <Text style={styles.meta}>{meta}</Text>

        {cancelled ? (
          <View style={styles.actions}>
            <Button size="sm" variant="secondary" icon="rotate-ccw" label={t("dayOff.reactivate")} onPress={on.onReactivate} />
          </View>
        ) : (
          <>
            <View style={styles.primary}>
              {started ? (
                <Segmented
                  value={s.status === SessionStatus.COMPLETED ? "yes" : s.status === SessionStatus.NO_SHOW ? "no" : ""}
                  options={[
                    { value: "yes", label: t("attendance.attended") },
                    { value: "no", label: t("attendance.noShow") },
                  ]}
                  onChange={(v) => {
                    const attended = v === "yes";
                    if ((attended && s.status !== SessionStatus.COMPLETED) || (!attended && s.status !== SessionStatus.NO_SHOW)) on.onAttendance(attended);
                  }}
                />
              ) : (
                <Segmented
                  value={s.status === SessionStatus.CONFIRMED ? SessionStatus.CONFIRMED : SessionStatus.WAITING_CONFIRMATION}
                  options={[
                    { value: SessionStatus.WAITING_CONFIRMATION, label: t("calendar.waiting") },
                    { value: SessionStatus.CONFIRMED, label: t("calendar.confirmed") },
                  ]}
                  onChange={(v) => v !== s.status && on.onToggleStatus(v)}
                />
              )}
            </View>
            <View style={styles.actions}>
              {!started && (
                <Button
                  size="sm"
                  variant="ghost"
                  icon="message-circle"
                  disabled={!canRemind}
                  label={!canRemind ? t("reminder.noPhone") : s.reminderSentAt ? t("reminder.sentShort") : t("reminder.send")}
                  onPress={on.onReminder}
                />
              )}
              {s.videoLink ? <Button size="sm" variant="ghost" icon="video" label={t("sessionType.join")} onPress={() => Linking.openURL(s.videoLink)} /> : null}
              {!started && <Button size="sm" variant="ghost" icon="clock" label={t("week.reschedule")} onPress={on.onReschedule} />}
              <Button size="sm" variant="ghost" icon="file-text" label={hasNote ? t("notes.sessionHasNote") : t("notes.session")} onPress={on.onNote} />
              <Button size="sm" variant="ghost" icon="x" label={t("calendar.removePatient")} onPress={on.onRemove} />
            </View>
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 12 },
  flex: { flex: 1, minWidth: 0 },
  headerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12 },
  dateTitle: { ...type.title, color: colors.text, flexShrink: 1 },
  notes: { gap: 6 },
  dayNote: { flexDirection: "row", alignItems: "center", gap: 8 },
  dayNoteText: { fontSize: 13 },
  dayActionRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginLeft: -10 },
  sectionTitle: { ...type.label, color: colors.textMuted, textTransform: "uppercase", marginTop: 4 },
  emptyText: { fontSize: 14, color: colors.textSecondary },
  list: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border },
  row: { flexDirection: "row", gap: 12, paddingVertical: 12, paddingHorizontal: 14 },
  rowDivider: { borderTopWidth: 1, borderTopColor: colors.border },
  time: { width: 48, fontSize: 15, fontWeight: "600", color: colors.text, paddingTop: 1, fontVariant: ["tabular-nums"] },
  muted: { color: colors.textMuted },
  nameLine: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  name: { fontSize: 15, fontWeight: "500", color: colors.text },
  cancelledName: { color: colors.textMuted, textDecorationLine: "line-through" },
  meta: { fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  primary: { marginTop: 10 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 2, marginTop: 8, marginLeft: -10 },
  addToggle: { alignSelf: "flex-start", marginLeft: -10 },
  addPanel: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: 12, gap: 4 },
  search: {
    backgroundColor: colors.surfaceSoft, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md,
    paddingHorizontal: 12, paddingVertical: 8, fontSize: 14, color: colors.text, marginBottom: 6,
  },
  suggestRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8 },
});
