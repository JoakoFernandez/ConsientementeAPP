import React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { Patient } from "@consientemente/core";
import { formatCurrency, getWeekDayLabel } from "../utils/formatters";
import { displayIsMinor } from "../utils/birthdays";
import { t } from "../i18n";
import { colors } from "../theme";
import { Badge } from "./ui/Badge";
import { Icon } from "./ui/Icon";

interface PatientCardProps {
  patient: Patient;
  first?: boolean;
  onPress: (patient: Patient) => void;
}

/** One row of the patient list: name, regular schedule and fee. */
export function PatientCard({ patient, first, onPress }: PatientCardProps) {
  const freqLabel =
    patient.paymentFrequency === "PER_SESSION" ? t("patient.perSession") : patient.paymentFrequency === "WEEKLY" ? t("patient.weekly") : t("patient.monthly");
  const schedule = patient.regularSchedules.map((s) => `${getWeekDayLabel(s.weekDay)} ${s.time}`).join(" · ");
  return (
    <Pressable
      onPress={() => onPress(patient)}
      accessibilityRole="button"
      style={({ hovered }: any) => [styles.row, !first && styles.divider, hovered && styles.hover]}
    >
      <View style={styles.flex}>
        <View style={styles.nameLine}>
          <Text style={styles.name} numberOfLines={1}>{patient.name}</Text>
          {displayIsMinor(patient) && <Badge tone="info" label={t("patient.minor")} />}
        </View>
        <Text style={styles.meta} numberOfLines={1}>
          {[schedule || t("calendar.noFixedSchedule"), `${freqLabel} ${formatCurrency(patient.paymentAmount)}`].join("  ·  ")}
        </Text>
      </View>
      <Icon name="chevron-right" size={18} color={colors.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, paddingHorizontal: 16 },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  hover: { backgroundColor: colors.surfaceMuted },
  flex: { flex: 1, minWidth: 0 },
  nameLine: { flexDirection: "row", alignItems: "center", gap: 8 },
  name: { fontSize: 15, fontWeight: "500", color: colors.text, flexShrink: 1 },
  meta: { fontSize: 13, color: colors.textSecondary, marginTop: 2 },
});
