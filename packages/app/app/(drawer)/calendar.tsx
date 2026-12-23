import React, { useCallback, useEffect, useRef, useState } from "react";
import { View, Text, Pressable, StyleSheet, ScrollView, useWindowDimensions } from "react-native";
import { useFocusEffect } from "expo-router";
import { SessionStatus, Patient, Session, CancelReason, CalendarExceptionKind, ClinicalNote, eachDateKey, fromDateKey } from "@consientemente/core";
import { useCalendarStore } from "../../src/stores/calendarStore";
import { useSessionStore } from "../../src/stores/sessionStore";
import { usePatientStore } from "../../src/stores/patientStore";
import { CalendarGrid } from "../../src/components/CalendarGrid";
import { DateDetailPanel, DayAction } from "../../src/components/DateDetailPanel";
import { TimeOffModal, TimeOffMode } from "../../src/components/TimeOffModal";
import { useCalendarExceptionStore } from "../../src/stores/calendarExceptionStore";
import { SessionFormModal, SessionFormInput } from "../../src/components/SessionFormModal";
import { t } from "../../src/i18n";
import { askConfirm } from "../../src/utils/alert";
import { attempt } from "../../src/utils/errors";
import { formatDate, formatTime, getMonthNames, getMonthRange, getWeekRange, isSameDay, toDateKey } from "../../src/utils/date";
import {
  getHolidaysForRange,
  getHoliday,
  getNationalHoliday,
  getVacation,
  getWorkingDayOverride,
  getExtraHoliday,
} from "../../src/utils/holidays";
import { isRegularSlot, slotDate, DEFAULT_SESSION_DURATION } from "../../src/utils/schedule";
import { ensureRegularSessions } from "../../src/utils/regularSessions";
import { markWorkingDay, removeDayOff } from "../../src/utils/dayOff";
import { birthdayKeysInRange, birthdaysOn } from "../../src/utils/birthdays";
import { useSettingsStore } from "../../src/stores/settingsStore";
import { NoteEditorModal } from "../../src/components/NoteEditorModal";
import { useSessionTypeStore } from "../../src/stores/sessionTypeStore";
import { createClinicalNoteRepository } from "../../src/adapters/repositoryFactory";
import { WeekView } from "../../src/components/WeekView";
import { RescheduleModal } from "../../src/components/RescheduleModal";
import { slotWarnings } from "../../src/utils/slotCheck";
import { Segmented } from "../../src/components/ui/Segmented";
import { Button } from "../../src/components/ui/Button";
import { Icon } from "../../src/components/ui/Icon";
import { LoadingScreen } from "../../src/components/ui/Spinner";
import { colors, radius, type } from "../../src/theme";

const noteRepo = createClinicalNoteRepository();
type ViewMode = "month" | "week";
const MOVABLE = new Set<string>([SessionStatus.WAITING_CONFIRMATION, SessionStatus.CONFIRMED, SessionStatus.SCHEDULED]);
/** From this window width the day plan sits beside the calendar instead of below it. */
const SIDE_BY_SIDE_MIN_WIDTH = 1100;

export default function Calendar() {
  const { selectedDate, currentMonth, setSelectedDate, setCurrentMonth, goToPrevMonth, goToNextMonth, goToToday } = useCalendarStore();
  const { sessions, loadByRange: loadSessions, schedule, setStatus, markAttendance, markReminderSent, reschedule } = useSessionStore();
  const { patients, load: loadPatients } = usePatientStore();
  // Subscribing to `exceptions` re-renders the calendar when vacations/holiday changes are edited.
  const { exceptions, load: loadExceptions } = useCalendarExceptionStore();
  const showBirthdays = useSettingsStore((s) => s.showBirthdays);
  const { types: sessionTypes, load: loadSessionTypes } = useSessionTypeStore();
  const { width } = useWindowDimensions();
  const sideBySide = width >= SIDE_BY_SIDE_MIN_WIDTH;
  const [loaded, setLoaded] = useState(false);
  const [showSessionModal, setShowSessionModal] = useState(false);
  const [timeOffMode, setTimeOffMode] = useState<TimeOffMode | null>(null);
  const [noteTarget, setNoteTarget] = useState<{ session: Session; note: ClinicalNote | null } | null>(null);
  const [dayNotes, setDayNotes] = useState<ClinicalNote[]>([]);
  const [viewMode, setViewMode] = useState<ViewMode>("month");
  const [rescheduling, setRescheduling] = useState<Session | null>(null);
  const week = getWeekRange(selectedDate);
  const weekKey = viewMode === "week" ? toDateKey(week.from) : "";
  // Date range whose sessions are currently in the store.
  const loadedRange = useRef<{ from: Date; to: Date } | null>(null);

  // Reload on focus: the session store is shared with the patient detail screen.
  useFocusEffect(
    useCallback(() => {
      reload();
    }, [currentMonth, weekKey])
  );

  useEffect(() => {
    if (selectedDate.getMonth() === currentMonth.getMonth() && selectedDate.getFullYear() === currentMonth.getFullYear()) return;
    setCurrentMonth(new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1));
  }, [selectedDate]);

  // Selecting a day inside the loaded range creates its regular sessions, then refreshes the list.
  useEffect(() => {
    const range = loadedRange.current;
    if (!range || selectedDate < range.from || selectedDate >= range.to) return;
    ensureRegularSessions(selectedDate)
      .then((created) => {
        if (created > 0) return loadSessions(range.from, range.to);
      })
      .catch((e) => console.error("ensureRegularSessions:", e));
  }, [selectedDate]);

  /** Visible range (month, or Monday-Sunday in week view) after creating its days' regular sessions. */
  async function reload() {
    const selected = useCalendarStore.getState().selectedDate;
    const range = viewMode === "week" ? getWeekRange(selected) : getMonthRange(currentMonth);
    try {
      await Promise.all([loadPatients(), loadExceptions(), loadSessionTypes()]);
      const days = viewMode === "week" ? Array.from({ length: 7 }, (_, i) => new Date(range.from.getFullYear(), range.from.getMonth(), range.from.getDate() + i)) : [selected];
      for (const day of days) if (day >= range.from && day < range.to) await ensureRegularSessions(day);
      await loadSessions(range.from, range.to);
      loadedRange.current = range;
    } catch (e) {
      console.error("calendar reload:", e);
    } finally {
      setLoaded(true);
    }
  }

  const selectedHoliday = getHoliday(selectedDate);
  const activeSessions = sessions.filter((s) => s.status !== SessionStatus.CANCELLED);
  const monthSessionDates = activeSessions.map((s) => toDateKey(new Date(s.date)));
  const { from: monthStart, to: nextMonthStart } = getMonthRange(currentMonth);
  const holidays = getHolidaysForRange(monthStart, new Date(nextMonthStart.getTime() - 1));
  const vacationDays = new Set(
    exceptions.filter((e) => e.kind === CalendarExceptionKind.VACATION).flatMap((e) => eachDateKey(e.startDate, e.endDate))
  );

  const birthdayDays = showBirthdays ? birthdayKeysInRange(monthStart, nextMonthStart, patients) : new Set<string>();
  const selectedBirthdays = showBirthdays ? birthdaysOn(selectedDate, patients) : [];

  // Day plan: active sessions plus those cancelled by a holiday/vacation; removed and moved ones stay hidden.
  const isShownInDayPlan = (s: Session) =>
    s.status !== SessionStatus.CANCELLED || s.cancelReason === CancelReason.HOLIDAY || s.cancelReason === CancelReason.VACATION;
  const selectedDateSessions = sessions
    .filter((s) => isSameDay(new Date(s.date), selectedDate) && isShownInDayPlan(s))
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

  // Notes of the patients of the selected day, to mark sessions that already have one.
  const dayPatientIds = [...new Set(selectedDateSessions.map((s) => s.patientId))].sort().join(",");
  async function reloadDayNotes() {
    const ids = dayPatientIds ? dayPatientIds.split(",") : [];
    setDayNotes((await Promise.all(ids.map((pid) => noteRepo.findByPatientId(pid)))).flat());
  }
  useEffect(() => {
    reloadDayNotes();
  }, [dayPatientIds]);
  const sessionsWithNotes = new Set(dayNotes.map((n) => n.sessionId).filter((x): x is string => !!x));

  const selectedVacation = getVacation(selectedDate);
  const nationalHoliday = getNationalHoliday(selectedDate);
  const workingDayOverride = getWorkingDayOverride(selectedDate);
  const extraHoliday = getExtraHoliday(selectedDate);
  const nameOf = (patientId: string) => patients.find((p) => p.id === patientId)?.name ?? "";

  async function runDayChange(title: string, message: string, done: string, change: () => Promise<void>) {
    if (!(await askConfirm(title, message))) return;
    await attempt(async () => {
      await change();
      await reload();
    }, done);
  }

  const dayActions: DayAction[] = [];
  if (selectedVacation) {
    dayActions.push({
      label: t("dayOff.removeVacation"),
      tone: "danger",
      onPress: () =>
        runDayChange(
          t("dayOff.removeVacation"),
          t("dayOff.removeVacationConfirm", {
            from: formatDate(fromDateKey(selectedVacation.startDate)!),
            to: formatDate(fromDateKey(selectedVacation.endDate)!),
          }),
          t("feedback.vacationRemoved"),
          () => removeDayOff(selectedVacation)
        ),
    });
  } else {
    dayActions.push({ label: t("dayOff.vacation"), onPress: () => setTimeOffMode("vacation") });
  }
  if (extraHoliday) {
    dayActions.push({
      label: t("dayOff.removeExtraHoliday"),
      tone: "danger",
      onPress: () =>
        runDayChange(t("dayOff.removeExtraHoliday"), t("dayOff.removeExtraHolidayConfirm"), t("feedback.dayUpdated"), () => removeDayOff(extraHoliday)),
    });
  } else if (nationalHoliday && !workingDayOverride) {
    dayActions.push({
      label: t("dayOff.markWorkingDay"),
      onPress: () =>
        runDayChange(t("dayOff.markWorkingDay"), t("dayOff.markWorkingDayConfirm"), t("feedback.dayUpdated"), () => markWorkingDay(toDateKey(selectedDate))),
    });
  } else if (workingDayOverride) {
    dayActions.push({
      label: t("dayOff.unmarkWorkingDay"),
      onPress: () =>
        runDayChange(t("dayOff.unmarkWorkingDay"), t("dayOff.unmarkWorkingDayConfirm"), t("feedback.dayUpdated"), () => removeDayOff(workingDayOverride)),
    });
  } else {
    dayActions.push({ label: t("dayOff.markHoliday"), onPress: () => setTimeOffMode("holiday") });
  }

  /** Lists overlaps / holiday / vacation for a slot and asks to go ahead. True when clear or confirmed. */
  async function confirmSlot(date: Date, duration: number, intro: string, excludeId?: string): Promise<boolean> {
    const warnings = await slotWarnings(date, duration, excludeId);
    if (!intro && warnings.length === 0) return true;
    const details = warnings.length ? `\n\n${t("week.warnings")}\n• ${warnings.join("\n• ")}` : "";
    return askConfirm(t("week.slotWarningTitle"), `${intro}${details}`.trim(), warnings.length ? t("week.saveAnyway") : t("common.confirm"));
  }

  /** Puts a session back to the status it had before an action, for "Deshacer". */
  async function restoreStatus(session: Session) {
    if (session.status === SessionStatus.COMPLETED || session.status === SessionStatus.NO_SHOW) {
      await markAttendance(session.id, session.status === SessionStatus.COMPLETED);
    } else {
      await setStatus(session.id, session.status, session.cancelReason ?? undefined);
    }
  }

  async function moveSession(session: Session, date: Date) {
    let intro = t("week.moveConfirm", { name: nameOf(session.patientId), date: formatDate(date), time: formatTime(date) });
    if (session.status === SessionStatus.CONFIRMED) intro += `\n${t("week.reconfirm")}`;
    if (!(await confirmSlot(date, session.duration, intro, session.id))) return;
    const patient = patients.find((p) => p.id === session.patientId);
    // Moving a regular slot leaves a hidden placeholder so the slot is not booked again.
    const keepRegularSlot = !!patient && isRegularSlot(patient, new Date(session.date));
    const done = await attempt(async () => {
      await reschedule(session.id, date, { keepRegularSlot });
      return true;
    }, t("feedback.sessionMoved", { time: formatTime(date) }));
    if (done) {
      setRescheduling(null);
      await reload();
    }
  }

  async function createSession(input: SessionFormInput) {
    if (!(await confirmSlot(input.date, input.duration, ""))) return false;
    const created = await attempt(
      () =>
        schedule({
          patientId: input.patientId,
          date: input.date,
          duration: input.duration,
          notes: input.notes,
          typeId: input.typeId,
          fee: input.fee,
          videoLink: input.videoLink,
          status: SessionStatus.WAITING_CONFIRMATION,
        }),
      t("feedback.sessionCreated")
    );
    return !!created;
  }

  async function addPatient(patient: Patient, time?: string) {
    const date = slotDate(selectedDate, time ?? patient.regularSchedules?.[0]?.time ?? "09:00");
    if (!(await confirmSlot(date, DEFAULT_SESSION_DURATION, ""))) return;
    await attempt(
      () => schedule({ patientId: patient.id, date, duration: DEFAULT_SESSION_DURATION, status: SessionStatus.WAITING_CONFIRMATION }),
      t("feedback.patientAdded", { name: patient.name })
    );
  }

  const dayPanel = (
    <DateDetailPanel
      date={selectedDate}
      sessions={selectedDateSessions}
      patients={patients}
      holiday={selectedHoliday?.name ?? null}
      vacation={
        selectedVacation
          ? `${t("dayOff.vacation")}: ${formatDate(fromDateKey(selectedVacation.startDate)!)} – ${formatDate(fromDateKey(selectedVacation.endDate)!)}${selectedVacation.note ? ` · ${selectedVacation.note}` : ""}`
          : null
      }
      workingDayNote={workingDayOverride && nationalHoliday ? t("dayOff.workingDayBadge", { name: nationalHoliday.name }) : null}
      dayActions={dayActions}
      birthdays={selectedBirthdays}
      onAddPatient={addPatient}
      onNewSession={() => setShowSessionModal(true)}
      onRemovePatient={(s) =>
        attempt(() => setStatus(s.id, SessionStatus.CANCELLED, CancelReason.REMOVED), t("feedback.sessionRemoved", { name: nameOf(s.patientId) }), () =>
          attempt(() => restoreStatus(s))
        )
      }
      onToggleStatus={(s, status) =>
        attempt(() => setStatus(s.id, status), status === SessionStatus.CONFIRMED ? t("feedback.confirmed") : t("feedback.waiting"))
      }
      onReactivate={(s) => attempt(() => setStatus(s.id, SessionStatus.WAITING_CONFIRMATION), t("feedback.reactivated"))}
      onMarkAttendance={(s, attended) =>
        attempt(() => markAttendance(s.id, attended), attended ? t("feedback.attended") : t("feedback.noShow"), () => attempt(() => restoreStatus(s)))
      }
      sessionsWithNotes={sessionsWithNotes}
      typeNames={Object.fromEntries(sessionTypes.map((ty) => [ty.id, ty.name]))}
      onReminderSent={(s) => attempt(() => markReminderSent(s.id))}
      onOpenNote={(s) => setNoteTarget({ session: s, note: dayNotes.find((n) => n.sessionId === s.id) ?? null })}
      onReschedule={setRescheduling}
    />
  );

  const monthNames = getMonthNames();
  const shiftWeek = (days: number) => setSelectedDate(new Date(selectedDate.getFullYear(), selectedDate.getMonth(), selectedDate.getDate() + days));
  const weekLast = new Date(week.to.getTime() - 1);
  const title =
    viewMode === "week"
      ? `${week.from.getDate()} ${monthNames[week.from.getMonth()].slice(0, 3)} – ${weekLast.getDate()} ${monthNames[weekLast.getMonth()].slice(0, 3)} ${weekLast.getFullYear()}`
      : `${monthNames[currentMonth.getMonth()]} ${currentMonth.getFullYear()}`;

  const toolbar = (
    <View style={styles.toolbar}>
      <View style={styles.nav}>
        <NavArrow icon="chevron-left" label={viewMode === "week" ? t("week.prevWeek") : t("calendar.prevMonth")} onPress={viewMode === "week" ? () => shiftWeek(-7) : goToPrevMonth} />
        <Text style={styles.title}>{title}</Text>
        <NavArrow icon="chevron-right" label={viewMode === "week" ? t("week.nextWeek") : t("calendar.nextMonth")} onPress={viewMode === "week" ? () => shiftWeek(7) : goToNextMonth} />
      </View>
      <View style={styles.toolbarRight}>
        <Button size="sm" variant="secondary" label={t("calendar.today")} onPress={goToToday} />
        <Segmented
          value={viewMode}
          onChange={setViewMode}
          options={[
            { value: "month", label: t("week.month") },
            { value: "week", label: t("week.week") },
          ]}
        />
      </View>
    </View>
  );

  const calendarArea =
    viewMode === "week" ? (
      <View style={[styles.weekArea, !sideBySide && styles.weekAreaStacked]}>
        <WeekView
          weekStart={week.from}
          sessions={sessions}
          patients={patients}
          holidays={getHolidaysForRange(week.from, new Date(week.to.getTime() - 1))}
          vacationDays={vacationDays}
          selectedDate={selectedDate}
          onSelectDay={setSelectedDate}
          onMove={moveSession}
          onPressSession={(s) => (MOVABLE.has(s.status) ? setRescheduling(s) : setSelectedDate(new Date(s.date)))}
        />
        <Text style={styles.hint}>{t("week.dragHint")}</Text>
      </View>
    ) : (
      <CalendarGrid
        currentMonth={currentMonth}
        selectedDate={selectedDate}
        onSelectDate={setSelectedDate}
        sessionDates={monthSessionDates}
        holidays={holidays}
        vacationDays={vacationDays}
        birthdayDays={birthdayDays}
      />
    );

  if (!loaded) return <LoadingScreen />;

  return (
    <View style={styles.container}>
      {sideBySide ? (
        <View style={styles.columns}>
          <View style={styles.mainColumn}>
            {toolbar}
            {viewMode === "week" ? calendarArea : <ScrollView contentContainerStyle={styles.gridScroll}>{calendarArea}</ScrollView>}
          </View>
          <ScrollView style={styles.sideColumn} contentContainerStyle={styles.sideContent}>
            {dayPanel}
          </ScrollView>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.stacked}>
          {toolbar}
          {calendarArea}
          <View style={styles.stackedPanel}>{dayPanel}</View>
        </ScrollView>
      )}

      <RescheduleModal session={rescheduling} patientName={nameOf(rescheduling?.patientId ?? "")} onClose={() => setRescheduling(null)} onSubmit={moveSession} />

      {/* Outside the content: reloading must not unmount (and reset) open modals. */}
      <SessionFormModal visible={showSessionModal} patients={patients} initialDate={selectedDate} onClose={() => setShowSessionModal(false)} onCreate={createSession} />

      {noteTarget && (
        <NoteEditorModal
          visible
          patientId={noteTarget.session.patientId}
          patientName={nameOf(noteTarget.session.patientId)}
          note={noteTarget.note}
          sessionId={noteTarget.session.id}
          date={new Date(noteTarget.session.date)}
          onClose={() => setNoteTarget(null)}
          onSaved={reloadDayNotes}
        />
      )}

      <TimeOffModal
        visible={timeOffMode !== null}
        mode={timeOffMode ?? "vacation"}
        initialDate={selectedDate}
        onClose={() => setTimeOffMode(null)}
        onSaved={reload}
      />
    </View>
  );
}

function NavArrow({ icon, label, onPress }: { icon: "chevron-left" | "chevron-right"; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ hovered }: any) => [styles.arrow, hovered && styles.arrowHover]}>
      <Icon name={icon} size={20} color={colors.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  columns: { flex: 1, flexDirection: "row" },
  mainColumn: { flex: 1, paddingHorizontal: 24, paddingTop: 16 },
  gridScroll: { paddingBottom: 24 },
  sideColumn: { width: 420, flexGrow: 0, borderLeftWidth: 1, borderLeftColor: colors.border, backgroundColor: colors.surfaceSoft },
  sideContent: { padding: 20, paddingBottom: 40 },
  stacked: { padding: 16, paddingBottom: 48, gap: 4 },
  stackedPanel: { marginTop: 20 },
  toolbar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12, marginBottom: 16 },
  nav: { flexDirection: "row", alignItems: "center", gap: 4 },
  title: { ...type.title, color: colors.text, minWidth: 150, textAlign: "center" },
  toolbarRight: { flexDirection: "row", alignItems: "center", gap: 8 },
  arrow: { padding: 6, borderRadius: radius.md },
  arrowHover: { backgroundColor: colors.surfaceMuted },
  weekArea: { flex: 1, paddingBottom: 8 },
  weekAreaStacked: { height: 560 },
  hint: { fontSize: 12, color: colors.textMuted, textAlign: "center", marginTop: 6 },
});
