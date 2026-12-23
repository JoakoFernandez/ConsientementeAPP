import React, { useMemo, useRef, useState } from "react";
import { View, Text, StyleSheet, TouchableOpacity, PanResponder, ScrollView, LayoutChangeEvent } from "react-native";
import { Patient, Session, SessionStatus } from "@consientemente/core";
import { getWeekDayLabel } from "../utils/formatters";
import { statusTone, toneColors } from "./ui/Badge";
import { formatTime, isSameDay, toDateKey } from "../utils/date";
import { colors, radius } from "../theme";

export const WEEK_START_HOUR = 7;
export const WEEK_END_HOUR = 22;
const HOUR_PX = 48;
const PX_PER_MIN = HOUR_PX / 60;
const SNAP_MIN = 15;
const GUTTER = 44;
const WEEKDAY_IDS = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"];
const HIDDEN = new Set<string>([SessionStatus.CANCELLED]);

interface WeekViewProps {
  /** Monday of the week shown. */
  weekStart: Date;
  sessions: Session[];
  patients: Patient[];
  holidays: Record<string, string>;
  vacationDays: Set<string>;
  selectedDate: Date;
  onSelectDay: (date: Date) => void;
  /** Called after a drag with the snapped target date/time. */
  onMove: (session: Session, date: Date) => void;
  onPressSession: (session: Session) => void;
}

function dayOf(weekStart: Date, index: number): Date {
  return new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() + index);
}

export function WeekView({
  weekStart,
  sessions,
  patients,
  holidays,
  vacationDays,
  selectedDate,
  onSelectDay,
  onMove,
  onPressSession,
}: WeekViewProps) {
  const [gridWidth, setGridWidth] = useState(0);
  const colWidth = gridWidth / 7;
  const days = Array.from({ length: 7 }, (_, i) => dayOf(weekStart, i));
  const hours = Array.from({ length: WEEK_END_HOUR - WEEK_START_HOUR }, (_, i) => WEEK_START_HOUR + i);
  const today = new Date();

  const visible = sessions.filter((s) => {
    const d = new Date(s.date);
    return !HIDDEN.has(s.status) && d >= days[0] && d < dayOf(weekStart, 7);
  });
  const lanes = assignLanes(visible);
  const nowIndex = days.findIndex((d) => isSameDay(d, today));
  const nowMinutes = (today.getHours() - WEEK_START_HOUR) * 60 + today.getMinutes();

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <View style={{ width: GUTTER }} />
        {days.map((d, i) => {
          const key = toDateKey(d);
          const selected = isSameDay(d, selectedDate);
          return (
            <TouchableOpacity
              key={key}
              style={[styles.dayHeader, !!holidays[key] && styles.holidayHeader, selected && styles.selectedHeader]}
              onPress={() => onSelectDay(d)}
            >
              <Text style={[styles.dayName, selected && styles.selectedText]}>{getWeekDayLabel(WEEKDAY_IDS[i]).slice(0, 3)}</Text>
              <Text style={[styles.dayNumber, selected && styles.selectedText, isSameDay(d, today) && styles.todayNumber]}>
                {d.getDate()}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <ScrollView style={styles.body}>
        <View style={styles.bodyRow}>
          <View style={{ width: GUTTER }}>
            {hours.map((h) => (
              <Text key={h} style={[styles.hourLabel, { top: (h - WEEK_START_HOUR) * HOUR_PX }, h === WEEK_START_HOUR && { marginTop: 0 }]}>
                {String(h).padStart(2, "0")}:00
              </Text>
            ))}
          </View>
          <View style={styles.grid} onLayout={(e: LayoutChangeEvent) => setGridWidth(e.nativeEvent.layout.width)}>
            {days.map((d) => {
              const key = toDateKey(d);
              return (
                <View
                  key={key}
                  style={[styles.column, vacationDays.has(key) && styles.vacationColumn, !!holidays[key] && styles.holidayColumn]}
                >
                  {hours.map((h) => (
                    <View key={h} style={styles.hourLine} />
                  ))}
                </View>
              );
            })}
            {colWidth > 0 && nowIndex >= 0 && nowMinutes >= 0 && nowMinutes <= (WEEK_END_HOUR - WEEK_START_HOUR) * 60 && (
              <View pointerEvents="none" style={[styles.nowLine, { top: nowMinutes * PX_PER_MIN, left: nowIndex * colWidth, width: colWidth }]} />
            )}
            {colWidth > 0 &&
              visible.map((s) => (
                <SessionBlock
                  key={s.id}
                  lane={lanes.get(s.id) ?? { index: 0, count: 1 }}
                  session={s}
                  patientName={patients.find((p) => p.id === s.patientId)?.name ?? ""}
                  weekStart={weekStart}
                  colWidth={colWidth}
                  onMove={onMove}
                  onPress={onPressSession}
                />
              ))}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

/** Side-by-side position of sessions that overlap on the same day (greedy lanes per overlap group). */
function assignLanes(list: Session[]): Map<string, { index: number; count: number }> {
  const result = new Map<string, { index: number; count: number }>();
  const byDay = new Map<string, Session[]>();
  for (const s of list) {
    const key = toDateKey(new Date(s.date));
    byDay.set(key, [...(byDay.get(key) ?? []), s]);
  }
  for (const daySessions of byDay.values()) {
    const sorted = [...daySessions].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    let group: { s: Session; lane: number }[] = [];
    let groupEnd = 0;
    const close = () => {
      const count = Math.max(...group.map((g) => g.lane)) + 1;
      group.forEach((g) => result.set(g.s.id, { index: g.lane, count }));
      group = [];
    };
    for (const s of sorted) {
      const start = new Date(s.date).getTime();
      const end = start + s.duration * 60_000;
      if (group.length && start >= groupEnd) close();
      const laneEnds: number[] = [];
      group.forEach((g) => (laneEnds[g.lane] = Math.max(laneEnds[g.lane] ?? 0, new Date(g.s.date).getTime() + g.s.duration * 60_000)));
      let lane = laneEnds.findIndex((e) => e <= start);
      if (lane === -1) lane = laneEnds.length;
      group.push({ s, lane });
      groupEnd = Math.max(groupEnd, end);
    }
    if (group.length) close();
  }
  return result;
}

interface SessionBlockProps {
  lane: { index: number; count: number };
  session: Session;
  patientName: string;
  weekStart: Date;
  colWidth: number;
  onMove: (session: Session, date: Date) => void;
  onPress: (session: Session) => void;
}

const DRAGGABLE = new Set<string>([SessionStatus.WAITING_CONFIRMATION, SessionStatus.CONFIRMED, SessionStatus.SCHEDULED]);

function SessionBlock({ lane, session, patientName, weekStart, colWidth, onMove, onPress }: SessionBlockProps) {
  const [drag, setDrag] = useState<{ days: number; minutes: number } | null>(null);
  // PanResponder is created once; keep the latest props in a ref.
  const latest = useRef({ session, weekStart, colWidth, onMove, onPress });
  latest.current = { session, weekStart, colWidth, onMove, onPress };

  const start = new Date(session.date);
  const dayIndex = Math.round((new Date(start.getFullYear(), start.getMonth(), start.getDate()).getTime() - weekStart.getTime()) / 86_400_000);
  const minutesFromTop = (start.getHours() - WEEK_START_HOUR) * 60 + start.getMinutes();
  const draggable = DRAGGABLE.has(session.status);

  const snap = (dx: number, dy: number) => {
    const { colWidth: w } = latest.current;
    const days = Math.max(-dayIndex, Math.min(6 - dayIndex, Math.round(dx / w)));
    // Keep the session inside the visible hours (dragging far down must not reach the next day).
    const lastStart = (WEEK_END_HOUR - WEEK_START_HOUR) * 60 - latest.current.session.duration;
    const raw = Math.round(dy / PX_PER_MIN / SNAP_MIN) * SNAP_MIN;
    const minutes = Math.max(-minutesFromTop, Math.min(lastStart - minutesFromTop, raw));
    return { days, minutes };
  };

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderMove: (_, g) => {
          if (!DRAGGABLE.has(latest.current.session.status)) return;
          setDrag(snap(g.dx, g.dy));
        },
        onPanResponderRelease: (_, g) => {
          setDrag(null);
          const { session: s, onMove: move, onPress: press } = latest.current;
          if (Math.abs(g.dx) < 5 && Math.abs(g.dy) < 5) return press(s);
          if (!DRAGGABLE.has(s.status)) return;
          const { days, minutes } = snap(g.dx, g.dy);
          if (days === 0 && minutes === 0) return;
          const target = new Date(s.date);
          target.setDate(target.getDate() + days);
          target.setMinutes(target.getMinutes() + minutes);
          move(s, target);
        },
        onPanResponderTerminate: () => setDrag(null),
      }),
    []
  );

  const gridMinutes = (WEEK_END_HOUR - WEEK_START_HOUR) * 60;
  const top = Math.min(gridMinutes - 20 / PX_PER_MIN, Math.max(0, minutesFromTop + (drag?.minutes ?? 0))) * PX_PER_MIN;
  const laneWidth = (colWidth - 4) / (drag ? 1 : lane.count);
  const left = (dayIndex + (drag?.days ?? 0)) * colWidth + 2 + (drag ? 0 : lane.index * laneWidth);
  const height = Math.max(20, session.duration * PX_PER_MIN - 2);
  const tone = statusTone(session.status);

  return (
    <View
      {...responder.panHandlers}
      style={[
        styles.block,
        { top, left, width: laneWidth - (lane.count > 1 ? 2 : 0), height, borderColor: toneColors.fg[tone], backgroundColor: toneColors.bg[tone] },
        drag && styles.dragging,
        { cursor: draggable ? "grab" : "pointer", userSelect: "none" } as any,
      ]}
      testID={`week-session-${session.id}`}
      accessibilityRole="button"
    >
      <Text style={[styles.blockTime, { color: toneColors.fg[tone] }]} numberOfLines={1}>
        {formatTime(start)}
      </Text>
      <Text style={styles.blockName} numberOfLines={2}>
        {patientName}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: 8 },
  headerRow: { flexDirection: "row", marginBottom: 4 },
  dayHeader: { flex: 1, alignItems: "center", paddingVertical: 6, borderRadius: radius.md, marginHorizontal: 1 },
  holidayHeader: { backgroundColor: colors.dangerLight },
  selectedHeader: { backgroundColor: colors.primary },
  dayName: { fontSize: 12, fontWeight: "500", color: colors.textMuted, textTransform: "capitalize" },
  dayNumber: { fontSize: 16, fontWeight: "600", color: colors.text },
  todayNumber: { color: colors.primaryDark },
  selectedText: { color: colors.onPrimary },
  body: { flex: 1 },
  bodyRow: { flexDirection: "row", height: (WEEK_END_HOUR - WEEK_START_HOUR) * HOUR_PX },
  hourLabel: { position: "absolute", right: 6, fontSize: 11, color: colors.textMuted, marginTop: -7 },
  grid: { flex: 1, flexDirection: "row", position: "relative" },
  column: { flex: 1, borderLeftWidth: 1, borderLeftColor: colors.border },
  holidayColumn: { backgroundColor: colors.dangerLight },
  vacationColumn: { backgroundColor: colors.infoLight },
  hourLine: { height: HOUR_PX, borderTopWidth: 1, borderTopColor: colors.border },
  nowLine: { position: "absolute", height: 2, backgroundColor: colors.danger, zIndex: 5 },
  block: {
    position: "absolute",
    borderRadius: radius.sm,
    borderWidth: 1,
    paddingHorizontal: 4,
    paddingVertical: 2,
    overflow: "hidden",
  },
  dragging: { opacity: 0.85, zIndex: 10, shadowColor: "#000", shadowOpacity: 0.2, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } },
  blockTime: { fontSize: 10, fontWeight: "600" },
  blockName: { fontSize: 11, color: colors.text },
});
