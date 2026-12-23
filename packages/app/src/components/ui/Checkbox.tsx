import React from "react";
import { Pressable, Text, View, StyleSheet } from "react-native";
import { colors, radius } from "../../theme";
import { Icon } from "./Icon";

export function Checkbox({ label, value, onChange, testID }: { label: string; value: boolean; onChange: (v: boolean) => void; testID?: string }) {
  return (
    <Pressable
      onPress={() => onChange(!value)}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: value }}
      testID={testID}
      style={styles.row}
    >
      <View style={[styles.box, value && styles.boxOn]}>{value && <Icon name="check" size={14} color={colors.onPrimary} />}</View>
      <Text style={styles.text}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 4 },
  box: { width: 20, height: 20, borderRadius: radius.sm - 2, borderWidth: 1.5, borderColor: colors.borderStrong, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface },
  boxOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  text: { flex: 1, fontSize: 14, color: colors.text },
});
