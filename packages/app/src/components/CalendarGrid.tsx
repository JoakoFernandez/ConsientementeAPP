import React from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { getMonthDays, isSameDay, isSameMonth, toDateKey } from "../utils/date";
import { getWeekDayLabel } from "../utils/formatters";
import { colors, radius } from "../theme";

interface CalendarGridProps {
  currentMonth: Date;
  selectedDate: Date;
  onSelectDate: (date: Date) => void;
  sessionDates?: string[];
  paymentDates?: string[];
  holidays?: Record<string, string>;
  /** Day keys inside a vacation. */
  vacationDays?: Set<string>;
  /** Day keys with a patient birthday. */
  birthdayDays?: Set<string>;
}

const WEEKDAY_IDS = ["SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"];

export function CalendarGrid({
  currentMonth,
  selectedDate,
  onSelectDate,
  sessionDates = [],
  paymentDates = [],
  holidays = {},
  vacationDays = new Set(),
  birthdayDays = new Set(),
}: CalendarGridProps) {
  const days = getMonthDays(currentMonth.getFullYear(), currentMonth.getMonth());
  const today = new Date();

  return (
    <View style={styles.container}>
      <View style={styles.weekdayRow}>
        {WEEKDAY_IDS.map((d) => (
          <Text key={d} style={styles.weekdayText}>{getWeekDayLabel(d).slice(0, 3)}</Text>
        ))}
      </View>
      <View style={styles.daysGrid}>
        {days.map((day, i) => {
          const isSelected = isSameDay(day, selectedDate);
          const inMonth = isSameMonth(day, currentMonth);
          const isToday = isSameDay(day, today);
          const dateStr = toDateKey(day);
          const hasSession = sessionDates.includes(dateStr);
          const hasPayment = paymentDates.includes(dateStr);
          const isHoliday = holidays[dateStr] != null;
          const isVacation = vacationDays.has(dateStr);
          const isWeekend = day.getDay() === 0 || day.getDay() === 6;

          return (
            <TouchableOpacity
              key={i}
              style={[
                styles.dayCell,
                !inMonth && styles.otherMonth,
                isVacation && styles.vacationDay,
                isHoliday && styles.holidayDay,
                isSelected && styles.selectedDay,
                isToday && styles.todayDay,
              ]}
              onPress={() => onSelectDate(day)}
            >
              <Text style={[styles.dayText, isSelected && styles.selectedDayText, !inMonth && styles.otherMonthText, isHoliday && !isSelected && styles.holidayDayText]}>
                {day.getDate()}
              </Text>
              <View style={styles.dotRow}>
                {hasSession && <View style={[styles.dot, styles.sessionDot]} />}
                {hasPayment && <View style={[styles.dot, styles.paymentDot]} />}
                {isHoliday && <View style={[styles.dot, styles.holidayDot]} />}
                {isVacation && <View style={[styles.dot, styles.vacationDot]} />}
                {birthdayDays.has(dateStr) && <View style={[styles.dot, styles.birthdayDot]} />}
                {isWeekend && !isHoliday && !isVacation && !hasSession && !hasPayment && <View style={[styles.dot, styles.weekendDot]} />}
              </View>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Cap the width: cells are square, so on a wide browser the grid would push the day plan off-screen.
  container: { padding: 8, width: "100%", maxWidth: 520, alignSelf: "center" },
  weekdayRow: { flexDirection: "row", justifyContent: "space-around", marginBottom: 8 },
  weekdayText: { fontWeight: "600", fontSize: 12, color: colors.textSecondary, width: "14.28%", textAlign: "center" },
  daysGrid: { flexDirection: "row", flexWrap: "wrap" },
  dayCell: {
    width: "14.28%",
    aspectRatio: 1,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: radius.md,
    padding: 2,
  },
  selectedDay: { backgroundColor: colors.primary },
  otherMonth: { opacity: 0.35 },
  holidayDay: { backgroundColor: colors.dangerLight },
  vacationDay: { backgroundColor: colors.infoLight },
  todayDay: { borderWidth: 1, borderColor: colors.primary },
  dayText: { fontSize: 14, fontWeight: "500", color: colors.text },
  selectedDayText: { color: colors.white, fontWeight: "700" },
  otherMonthText: { color: colors.textMuted },
  holidayDayText: { color: colors.dangerText },
  dotRow: { flexDirection: "row", gap: 3, marginTop: 2 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  sessionDot: { backgroundColor: colors.info },
  paymentDot: { backgroundColor: colors.success },
  holidayDot: { backgroundColor: colors.danger },
  vacationDot: { backgroundColor: colors.info },
  birthdayDot: { backgroundColor: colors.warning },
  weekendDot: { backgroundColor: colors.border },
});
