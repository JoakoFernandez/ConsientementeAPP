import React from "react";
import { Text, View, StyleSheet } from "react-native";
import { colors, radius } from "../../theme";

export type Tone = "success" | "warning" | "danger" | "info" | "neutral" | "accent";

const BG: Record<Tone, string> = {
  success: colors.successLight,
  warning: colors.warningLight,
  danger: colors.dangerLight,
  info: colors.infoLight,
  neutral: colors.surfaceMuted,
  accent: colors.primarySoft,
};
const FG: Record<Tone, string> = {
  success: colors.successText,
  warning: colors.warningText,
  danger: colors.dangerText,
  info: colors.infoText,
  neutral: colors.textSecondary,
  accent: colors.primaryDark,
};

/** Small tinted label for a state (paid, pending, minor…). Text colour is readable on its tint. */
export function Badge({ label, tone = "neutral" }: { label: string; tone?: Tone }) {
  return (
    <View style={[styles.badge, { backgroundColor: BG[tone] }]}>
      <Text style={[styles.text, { color: FG[tone] }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

/** Tone of a session or payment status. */
export function statusTone(status: string): Tone {
  switch (status) {
    case "PAID":
    case "COMPLETED":
    case "CONFIRMED":
      return "success";
    case "PENDING":
    case "WAITING_CONFIRMATION":
      return "warning";
    case "OVERDUE":
    case "NO_SHOW":
      return "danger";
    case "SCHEDULED":
      return "info";
    default:
      return "neutral";
  }
}

export const toneColors = { bg: BG, fg: FG };

const styles = StyleSheet.create({
  badge: { borderRadius: radius.sm, paddingHorizontal: 7, paddingVertical: 2, alignSelf: "flex-start" },
  text: { fontSize: 12, fontWeight: "500" },
});
