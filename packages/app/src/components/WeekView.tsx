import React, { useMemo, useRef, useState } from "react";
import { View, Text, StyleSheet, TouchableOpacity, PanResponder, ScrollView, LayoutChangeEvent } from "react-native";
import { Patient, Session, SessionStatus } from "@consientemente/core";
import { getStatusColor, getWeekDayLabel } from "../utils/formatters";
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
            {colWidth > 0 &&
              visible.map((s) => (
                <SessionBlock
                  key={s.id}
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

interface SessionBlockProps {
  session: Session;
  patientName: string;
  weekStart: Date;
  colWidth: number;
  onMove: (session: Session, date: Date) => void;
  onPress: (session: Session) => void;
}

const DRAGGABLE = new Set<string>([SessionStatus.WAITING_CONFIRMATION, SessionStatus.CONFIRMED, SessionStatus.SCHEDULED]);

function SessionBlock({ session, patientName, weekStart, colWidth, onMove, onPress }: SessionBlockProps) {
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
    const minutes = Math.round(dy / PX_PER_MIN / SNAP_MIN) * SNAP_MIN;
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

  const top = Math.max(0, (minutesFromTop + (drag?.minutes ?? 0)) * PX_PER_MIN);
  const left = (dayIndex + (drag?.days ?? 0)) * colWidth + 2;
  const height = Math.max(20, session.duration * PX_PER_MIN - 2);
  const color = getStatusColor(session.status);

  return (
    <View
      {...responder.panHandlers}
      style={[
        styles.block,
        { top, left, width: colWidth - 4, height, borderLeftColor: color, backgroundColor: `${color}33` },
        drag && styles.dragging,
        { cursor: draggable ? "grab" : "pointer", userSelect: "none" } as any,
      ]}
      testID={`week-session-${session.id}`}
      accessibilityRole="button"
    >
      <Text style={styles.blockTime} numberOfLines={1}>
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
  dayHeader: { flex: 1, alignItems: "center", paddingVertical: 6, borderRadius: radius.sm },
  holidayHeader: { backgroundColor: colors.dangerLight },
  selectedHeader: { backgroundColor: colors.primary },
  dayName: { fontSize: 12, fontWeight: "600", color: colors.textSecondary },
  dayNumber: { fontSize: 16, fontWeight: "700", color: colors.text },
  todayNumber: { textDecorationLine: "underline" },
  selectedText: { color: colors.white },
  body: { flex: 1 },
  bodyRow: { flexDirection: "row", height: (WEEK_END_HOUR - WEEK_START_HOUR) * HOUR_PX },
  hourLabel: { position: "absolute", right: 6, fontSize: 11, color: colors.textMuted, marginTop: -7 },
  grid: { flex: 1, flexDirection: "row", position: "relative" },
  column: { flex: 1, borderLeftWidth: 1, borderLeftColor: colors.border },
  holidayColumn: { backgroundColor: colors.dangerLight },
  vacationColumn: { backgroundColor: colors.infoLight },
  hourLine: { height: HOUR_PX, borderTopWidth: 1, borderTopColor: colors.border },
  block: {
    position: "absolute",
    borderRadius: 6,
    borderLeftWidth: 4,
    paddingHorizontal: 4,
    paddingVertical: 2,
    overflow: "hidden",
  },
  dragging: { opacity: 0.75, zIndex: 10, shadowColor: colors.shadow, shadowOpacity: 0.25, shadowRadius: 8 },
  blockTime: { fontSize: 10, fontWeight: "700", color: colors.text },
  blockName: { fontSize: 11, color: colors.text },
});
