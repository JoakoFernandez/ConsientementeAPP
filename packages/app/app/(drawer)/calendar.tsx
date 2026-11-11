import React, { useCallback, useEffect, useRef, useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, ActivityIndicator } from "react-native";
import { useFocusEffect } from "expo-router";
import { SessionStatus, Patient } from "@consientemente/core";
import { useCalendarStore } from "../../src/stores/calendarStore";
import { useSessionStore } from "../../src/stores/sessionStore";
import { usePatientStore } from "../../src/stores/patientStore";
import { CalendarGrid } from "../../src/components/CalendarGrid";
import { DateDetailPanel } from "../../src/components/DateDetailPanel";
import { SessionFormModal } from "../../src/components/SessionFormModal";
import { t } from "../../src/i18n";
import { confirmAction } from "../../src/utils/alert";
import { getMonthNames, getMonthRange, isSameDay, toDateKey } from "../../src/utils/date";
import { getHolidaysForRange, getHoliday, getWeekDay } from "../../src/utils/holidays";
import { colors, radius } from "../../src/theme";

const DEFAULT_DURATION = 50;

export default function Calendar() {
  const { selectedDate, currentMonth, setSelectedDate, setCurrentMonth, goToPrevMonth, goToNextMonth, goToToday } = useCalendarStore();
  const { sessions, loadByRange: loadSessions, schedule, setStatus } = useSessionStore();
  const { patients, load: loadPatients } = usePatientStore();
  const [loading, setLoading] = useState(true);
  const [showSessionModal, setShowSessionModal] = useState(false);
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
    await Promise.all([loadPatients(), loadSessions(from, to)]);
    loadedMonthKey.current = toDateKey(from);
    await ensureScheduleSessions(useCalendarStore.getState().selectedDate);
    setLoading(false);
  }

  const selectedHoliday = getHoliday(selectedDate);

  // Materialises the regular-schedule sessions of a day. Reads fresh store state (not render
  // closures) and treats CANCELLED sessions as existing, so removed patients are not re-added.
  async function ensureScheduleSessions(date: Date) {
    const dayKey = toDateKey(date);
    const monthKey = toDateKey(new Date(date.getFullYear(), date.getMonth(), 1));
    if (loadedMonthKey.current !== monthKey || getHoliday(date) || ensuringDays.current.has(dayKey)) return;
    ensuringDays.current.add(dayKey);
    try {
      const dayWeekDay = getWeekDay(date);
      const daySessions = useSessionStore.getState().sessions.filter((s) => isSameDay(new Date(s.date), date));
      const existingKeys = new Set(
        daySessions.map((s) => {
          const d = new Date(s.date);
          const hh = String(d.getHours()).padStart(2, "0");
          const mm = String(d.getMinutes()).padStart(2, "0");
          return `${s.patientId}|${hh}:${mm}`;
        })
      );
      for (const p of usePatientStore.getState().patients) {
        if (!p.isActive) continue;
        for (const sc of p.regularSchedules) {
          if (sc.weekDay !== dayWeekDay) continue;
          const sessionDate = new Date(date);
          const [h, m] = sc.time.split(":").map((n) => parseInt(n, 10));
          sessionDate.setHours(h || 9, m || 0, 0, 0);
          const hh = String(sessionDate.getHours()).padStart(2, "0");
          const mm = String(sessionDate.getMinutes()).padStart(2, "0");
          const key = `${p.id}|${hh}:${mm}`;
          if (existingKeys.has(key)) continue;
          existingKeys.add(key);
          await schedule({
            patientId: p.id,
            date: sessionDate,
            duration: DEFAULT_DURATION,
            status: SessionStatus.WAITING_CONFIRMATION,
          });
        }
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

  const selectedDateSessions = activeSessions.filter((s) => isSameDay(new Date(s.date), selectedDate));

  async function createSession(input: { patientId: string; date: Date; duration: number; notes?: string }) {
    await schedule({
      patientId: input.patientId,
      date: input.date,
      duration: input.duration,
      notes: input.notes,
      status: SessionStatus.WAITING_CONFIRMATION,
    });
  }

  async function addPatient(patient: Patient, time?: string) {
    const confirm = (confirmed: boolean) => {
      const date = new Date(selectedDate);
      const t = time ?? patient.regularSchedules?.[0]?.time ?? `${date.getHours()}:${String(date.getMinutes()).padStart(2, "0")}`;
      const [h, m] = t.split(":").map((n) => parseInt(n, 10));
      date.setHours(h || 9, m || 0, 0, 0);
      schedule({
        patientId: patient.id,
        date,
        duration: DEFAULT_DURATION,
        status: confirmed ? SessionStatus.CONFIRMED : SessionStatus.WAITING_CONFIRMATION,
      });
    };

    if (selectedHoliday) {
      confirmAction(
        t("calendar.holiday"),
        t("calendar.holidayWarning", { name: selectedHoliday.name }),
        () => confirm(false),
        t("calendar.confirmHolidayAdd"),
        t("calendar.cancelHolidayAdd")
      );
    } else {
      confirm(false);
    }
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
          />
          <ScrollView style={styles.detailScroll}>
            <DateDetailPanel
              date={selectedDate}
              sessions={selectedDateSessions}
              patients={patients}
              holiday={selectedHoliday?.name ?? null}
              onAddPatient={addPatient}
              onNewSession={() => setShowSessionModal(true)}
              onRemovePatient={(s) => setStatus(s.id, SessionStatus.CANCELLED)}
              onToggleStatus={(s, status) => setStatus(s.id, status)}
            />
          </ScrollView>

          <SessionFormModal
            visible={showSessionModal}
            patients={patients}
            initialDate={selectedDate}
            onClose={() => setShowSessionModal(false)}
            onCreate={createSession}
          />
        </>
      )}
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
