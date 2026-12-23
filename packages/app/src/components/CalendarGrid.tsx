import React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { getMonthDays, isSameDay, isSameMonth, toDateKey } from "../utils/date";
import { getWeekDayLabel } from "../utils/formatters";
import { t } from "../i18n";
import { colors, radius } from "../theme";

interface CalendarGridProps {
  currentMonth: Date;
  selectedDate: Date;
  onSelectDate: (date: Date) => void;
  sessionDates?: string[];
  holidays?: Record<string, string>;
  /** Day keys inside a vacation. */
  vacationDays?: Set<string>;
  /** Day keys with a patient birthday. */
  birthdayDays?: Set<string>;
}

const WEEKDAY_IDS = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"];

export function CalendarGrid({
  currentMonth,
  selectedDate,
  onSelectDate,
  sessionDates = [],
  holidays = {},
  vacationDays = new Set(),
  birthdayDays = new Set(),
}: CalendarGridProps) {
  const days = getMonthDays(currentMonth.getFullYear(), currentMonth.getMonth());
  const today = new Date();
  const withSessions = new Set(sessionDates);

  return (
    <View style={styles.container}>
      <View style={styles.weekdayRow}>
        {WEEKDAY_IDS.map((d) => (
          <Text key={d} style={styles.weekdayText}>{getWeekDayLabel(d).slice(0, 3)}</Text>
        ))}
      </View>
      <View style={styles.daysGrid}>
        {days.map((day) => {
          const key = toDateKey(day);
          const isSelected = isSameDay(day, selectedDate);
          const inMonth = isSameMonth(day, currentMonth);
          const isToday = isSameDay(day, today);
          const holiday = holidays[key];
          const isVacation = vacationDays.has(key);
          const label = [day.getDate(), holiday, isVacation ? t("dayOff.vacation") : null].filter(Boolean).join(", ");

          return (
            <Pressable
              key={key}
              accessibilityRole="button"
              accessibilityLabel={label}
              accessibilityState={{ selected: isSelected }}
              style={({ hovered }: any) => [
                styles.dayCell,
                isVacation && styles.vacationDay,
                holiday != null && styles.holidayDay,
                hovered && !isSelected && styles.hover,
                isSelected && styles.selectedDay,
                !inMonth && styles.otherMonth,
              ]}
              onPress={() => onSelectDate(day)}
            >
              <View style={[styles.number, isToday && !isSelected && styles.today]}>
                <Text
                  style={[
                    styles.dayText,
                    holiday != null && styles.holidayDayText,
                    isToday && !isSelected && styles.todayText,
                    isSelected && styles.selectedDayText,
                  ]}
                >
                  {day.getDate()}
                </Text>
              </View>
              <View style={styles.dotRow}>
                {withSessions.has(key) && <View style={[styles.dot, { backgroundColor: isSelected ? colors.onPrimary : colors.primary }]} />}
                {birthdayDays.has(key) && <View style={[styles.dot, { backgroundColor: colors.success }]} />}
              </View>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.legend}>
        <Legend swatch={<View style={[styles.dot, { backgroundColor: colors.primary }]} />} label={t("calendar.legendSessions")} />
        <Legend swatch={<View style={[styles.dot, { backgroundColor: colors.success }]} />} label={t("calendar.legendBirthday")} />
        <Legend swatch={<View style={[styles.swatch, { backgroundColor: colors.dangerLight }]} />} label={t("calendar.holiday")} />
        <Legend swatch={<View style={[styles.swatch, { backgroundColor: colors.infoLight }]} />} label={t("dayOff.vacation")} />
      </View>
    </View>
  );
}

function Legend({ swatch, label }: { swatch: React.ReactNode; label: string }) {
  return (
    <View style={styles.legendItem}>
      {swatch}
      <Text style={styles.legendText}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { width: "100%", maxWidth: 460, alignSelf: "center" },
  weekdayRow: { flexDirection: "row", marginBottom: 4 },
  weekdayText: { fontWeight: "500", fontSize: 12, color: colors.textMuted, width: "14.28%", textAlign: "center", textTransform: "capitalize" },
  daysGrid: { flexDirection: "row", flexWrap: "wrap" },
  dayCell: { width: "14.28%", aspectRatio: 1.1, justifyContent: "center", alignItems: "center", borderRadius: radius.md, gap: 3 },
  hover: { backgroundColor: colors.surfaceMuted },
  selectedDay: { backgroundColor: colors.primary },
  otherMonth: { opacity: 0.35 },
  holidayDay: { backgroundColor: colors.dangerLight },
  vacationDay: { backgroundColor: colors.infoLight },
  number: { minWidth: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  today: { borderWidth: 1.5, borderColor: colors.primary },
  dayText: { fontSize: 14, color: colors.text },
  todayText: { color: colors.primaryDark, fontWeight: "600" },
  selectedDayText: { color: colors.onPrimary, fontWeight: "600" },
  holidayDayText: { color: colors.dangerText },
  dotRow: { flexDirection: "row", gap: 3, height: 5 },
  dot: { width: 5, height: 5, borderRadius: 3 },
  swatch: { width: 12, height: 12, borderRadius: 3 },
  legend: { flexDirection: "row", flexWrap: "wrap", gap: 14, marginTop: 10, paddingHorizontal: 4 },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  legendText: { fontSize: 12, color: colors.textSecondary },
});
