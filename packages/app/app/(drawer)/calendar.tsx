import React, { useCallback, useEffect, useRef, useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, ActivityIndicator } from "react-native";
import { useFocusEffect } from "expo-router";
import { SessionStatus, Patient, Session, CancelReason, CalendarExceptionKind, eachDateKey, fromDateKey } from "@consientemente/core";
import { useCalendarStore } from "../../src/stores/calendarStore";
import { useSessionStore } from "../../src/stores/sessionStore";
import { usePatientStore } from "../../src/stores/patientStore";
import { CalendarGrid } from "../../src/components/CalendarGrid";
import { DateDetailPanel, DayAction } from "../../src/components/DateDetailPanel";
import { TimeOffModal, TimeOffMode } from "../../src/components/TimeOffModal";
import { useCalendarExceptionStore } from "../../src/stores/calendarExceptionStore";
import { SessionFormModal, SessionFormInput } from "../../src/components/SessionFormModal";
import { t } from "../../src/i18n";
import { askConfirm, showAlert } from "../../src/utils/alert";
import { formatDate, getMonthNames, getMonthRange, isSameDay, toDateKey } from "../../src/utils/date";
import {
  getHolidaysForRange,
  getHoliday,
  getNationalHoliday,
  getVacation,
  getWorkingDayOverride,
  getExtraHoliday,
} from "../../src/utils/holidays";
import { regularSlotsOn, slotDate, slotKey, DEFAULT_SESSION_DURATION } from "../../src/utils/schedule";
import { markWorkingDay, removeDayOff } from "../../src/utils/dayOff";
import { birthdayKeysInRange, birthdaysOn } from "../../src/utils/birthdays";
import { useSettingsStore } from "../../src/stores/settingsStore";
import { NoteEditorModal } from "../../src/components/NoteEditorModal";
import { useSessionTypeStore } from "../../src/stores/sessionTypeStore";
import { createClinicalNoteRepository } from "../../src/adapters/repositoryFactory";
import { ClinicalNote } from "@consientemente/core";

const noteRepo = createClinicalNoteRepository();
import { colors, radius } from "../../src/theme";

export default function Calendar() {
  const { selectedDate, currentMonth, setSelectedDate, setCurrentMonth, goToPrevMonth, goToNextMonth, goToToday } = useCalendarStore();
  const { sessions, loadByRange: loadSessions, schedule, setStatus, markAttendance, markReminderSent } = useSessionStore();
  const { patients, load: loadPatients } = usePatientStore();
  // Subscribing to `exceptions` re-renders the calendar when vacations/holiday changes are edited.
  const { exceptions, load: loadExceptions } = useCalendarExceptionStore();
  const showBirthdays = useSettingsStore((s) => s.showBirthdays);
  const { types: sessionTypes, load: loadSessionTypes } = useSessionTypeStore();
  const [loading, setLoading] = useState(true);
  const [showSessionModal, setShowSessionModal] = useState(false);
  const [timeOffMode, setTimeOffMode] = useState<TimeOffMode | null>(null);
  const [noteTarget, setNoteTarget] = useState<{ session: Session; note: ClinicalNote | null } | null>(null);
  const [dayNotes, setDayNotes] = useState<ClinicalNote[]>([]);
  // Month whose sessions are currently in the store; auto-scheduling only runs against it.
  const loadedMonthKey = useRef<string | null>(null);
  // Days currently being auto-scheduled, to avoid concurrent runs creating duplicates.
  const ensuringDays = useRef(new Set<string>());

  // Reload on focus: the session store is shared with the patient detail screen.
  useFocusEffect(
    useCallback(() => {
      loadMonthData();
    }, [currentMonth])
  );

  useEffect(() => {
    if (selectedDate.getMonth() === currentMonth.getMonth() && selectedDate.getFullYear() === currentMonth.getFullYear()) return;
    setCurrentMonth(new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1));
  }, [selectedDate]);

  useEffect(() => {
    ensureScheduleSessions(selectedDate);
  }, [selectedDate]);

  async function loadMonthData() {
    setLoading(true);
    loadedMonthKey.current = null;
    const { from, to } = getMonthRange(currentMonth);
    await Promise.all([loadPatients(), loadSessions(from, to), loadExceptions(), loadSessionTypes()]);
    loadedMonthKey.current = toDateKey(from);
    await ensureScheduleSessions(useCalendarStore.getState().selectedDate);
    setLoading(false);
  }

  const selectedHoliday = getHoliday(selectedDate);

  // Materialises the regular-schedule sessions of a day. Reads fresh store state (not render
  // closures) and treats CANCELLED sessions as existing, so removed patients are not re-added.
  // Regular patients are always added; on a holiday or vacation day they are created already
  // cancelled with that reason, so the professional sees who was affected.
  async function ensureScheduleSessions(date: Date) {
    const dayKey = toDateKey(date);
    const monthKey = toDateKey(new Date(date.getFullYear(), date.getMonth(), 1));
    if (loadedMonthKey.current !== monthKey || ensuringDays.current.has(dayKey)) return;
    ensuringDays.current.add(dayKey);
    try {
      const cancelReason = getHoliday(date) ? CancelReason.HOLIDAY : getVacation(date) ? CancelReason.VACATION : undefined;
      const daySessions = useSessionStore.getState().sessions.filter((s) => isSameDay(new Date(s.date), date));
      const existingKeys = new Set(daySessions.map((s) => slotKey(s.patientId, new Date(s.date))));
      for (const slot of regularSlotsOn(date, usePatientStore.getState().patients)) {
        const key = slotKey(slot.patient.id, slot.date);
        if (existingKeys.has(key)) continue;
        existingKeys.add(key);
        await schedule({
          patientId: slot.patient.id,
          date: slot.date,
          duration: DEFAULT_SESSION_DURATION,
          status: cancelReason ? SessionStatus.CANCELLED : SessionStatus.WAITING_CONFIRMATION,
          cancelReason,
        });
      }
    } catch (e) {
      console.error("ensureScheduleSessions error:", e);
    } finally {
      ensuringDays.current.delete(dayKey);
    }
  }

  const activeSessions = sessions.filter((s) => s.status !== SessionStatus.CANCELLED);
  const monthSessionDates = activeSessions.map((s) => toDateKey(new Date(s.date)));
  const { from: monthStart, to: nextMonthStart } = getMonthRange(currentMonth);
  const holidays = getHolidaysForRange(monthStart, new Date(nextMonthStart.getTime() - 1));
  const vacationDays = new Set(
    exceptions
      .filter((e) => e.kind === CalendarExceptionKind.VACATION)
      .flatMap((e) => eachDateKey(e.startDate, e.endDate))
  );

  const birthdayDays = showBirthdays ? birthdayKeysInRange(monthStart, nextMonthStart, patients) : new Set<string>();
  const selectedBirthdays = showBirthdays ? birthdaysOn(selectedDate, patients) : [];

  // Day plan: active sessions plus those cancelled by a holiday/vacation; removed ones stay hidden.
  const isShownInDayPlan = (s: Session) =>
    s.status !== SessionStatus.CANCELLED ||
    s.cancelReason === CancelReason.HOLIDAY ||
    s.cancelReason === CancelReason.VACATION;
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

  /** Warns before booking on a holiday or vacation day. Resolves false if the user backs out. */
  function confirmBookingOn(date: Date): Promise<boolean> {
    const holiday = getHoliday(date);
    if (holiday) {
      return askConfirm(
        t("calendar.holiday"),
        t("calendar.holidayWarning", { name: holiday.name }),
        t("calendar.confirmHolidayAdd"),
        t("calendar.cancelHolidayAdd")
      );
    }
    if (getVacation(date)) {
      return askConfirm(t("dayOff.vacation"), t("dayOff.vacationWarning"), t("calendar.confirmHolidayAdd"), t("calendar.cancelHolidayAdd"));
    }
    return Promise.resolve(true);
  }

  async function runDayChange(title: string, message: string, change: () => Promise<void>) {
    if (!(await askConfirm(title, message, t("common.confirm"), t("common.cancel")))) return;
    try {
      await change();
      await loadMonthData();
    } catch (e: any) {
      showAlert(t("common.error"), e?.message || String(e));
    }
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
      onPress: () => runDayChange(t("dayOff.removeExtraHoliday"), t("dayOff.removeExtraHolidayConfirm"), () => removeDayOff(extraHoliday)),
    });
  } else if (nationalHoliday && !workingDayOverride) {
    dayActions.push({
      label: t("dayOff.markWorkingDay"),
      onPress: () =>
        runDayChange(t("dayOff.markWorkingDay"), t("dayOff.markWorkingDayConfirm"), () => markWorkingDay(toDateKey(selectedDate))),
    });
  } else if (workingDayOverride) {
    dayActions.push({
      label: t("dayOff.unmarkWorkingDay"),
      onPress: () => runDayChange(t("dayOff.unmarkWorkingDay"), t("dayOff.unmarkWorkingDayConfirm"), () => removeDayOff(workingDayOverride)),
    });
  } else {
    dayActions.push({ label: t("dayOff.markHoliday"), onPress: () => setTimeOffMode("holiday") });
  }

  async function createSession(input: SessionFormInput) {
    if (!(await confirmBookingOn(input.date))) return;
    await schedule({
      patientId: input.patientId,
      date: input.date,
      duration: input.duration,
      notes: input.notes,
      typeId: input.typeId,
      fee: input.fee,
      videoLink: input.videoLink,
      status: SessionStatus.WAITING_CONFIRMATION,
    });
  }

  async function addPatient(patient: Patient, time?: string) {
    if (!(await confirmBookingOn(selectedDate))) return;
    await schedule({
      patientId: patient.id,
      date: slotDate(selectedDate, time ?? patient.regularSchedules?.[0]?.time ?? "09:00"),
      duration: DEFAULT_SESSION_DURATION,
      status: SessionStatus.WAITING_CONFIRMATION,
    });
  }

  const monthNames = getMonthNames();

  return (
    <View style={styles.container}>
      <View style={styles.monthNav}>
        <TouchableOpacity onPress={goToPrevMonth} style={styles.navTouch}>
          <Text style={styles.navBtn}>{"<"}</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={goToToday} style={styles.monthTouch}>
          <Text style={styles.monthTitle}>
            {monthNames[currentMonth.getMonth()]} {currentMonth.getFullYear()}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={goToNextMonth} style={styles.navTouch}>
          <Text style={styles.navBtn}>{">"}</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 20 }} />
      ) : (
        <>
          <CalendarGrid
            currentMonth={currentMonth}
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
            sessionDates={monthSessionDates}
            holidays={holidays}
            vacationDays={vacationDays}
            birthdayDays={birthdayDays}
          />
          <ScrollView style={styles.detailScroll}>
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
              onRemovePatient={(s) => setStatus(s.id, SessionStatus.CANCELLED, CancelReason.REMOVED)}
              onToggleStatus={(s, status) => setStatus(s.id, status)}
              onReactivate={(s) => setStatus(s.id, SessionStatus.WAITING_CONFIRMATION)}
              onMarkAttendance={(s, attended) => markAttendance(s.id, attended)}
              sessionsWithNotes={sessionsWithNotes}
              typeNames={Object.fromEntries(sessionTypes.map((ty) => [ty.id, ty.name]))}
              onReminderSent={(s) => markReminderSent(s.id)}
              onOpenNote={(s) => setNoteTarget({ session: s, note: dayNotes.find((n) => n.sessionId === s.id) ?? null })}
            />
          </ScrollView>
        </>
      )}

      {/* Outside the loading branch: reloading the month must not unmount (and reset) open modals. */}
      <SessionFormModal
        visible={showSessionModal}
        patients={patients}
        initialDate={selectedDate}
        onClose={() => setShowSessionModal(false)}
        onCreate={createSession}
      />

      {noteTarget && (
        <NoteEditorModal
          visible
          patientId={noteTarget.session.patientId}
          patientName={patients.find((p) => p.id === noteTarget.session.patientId)?.name ?? ""}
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
        onSaved={loadMonthData}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  monthNav: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    paddingHorizontal: 20, paddingVertical: radius.md, backgroundColor: colors.surfaceMuted,
  },
  navTouch: { paddingHorizontal: 6 },
  navBtn: { fontSize: 24, fontWeight: "700", color: colors.primary, paddingHorizontal: 10 },
  monthTouch: { paddingVertical: 4 },
  monthTitle: { fontSize: 18, fontWeight: "700", color: colors.text },
  detailScroll: { flex: 1 },
});
