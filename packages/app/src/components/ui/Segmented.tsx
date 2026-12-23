import React from "react";
import { Pressable, Text, View, StyleSheet, StyleProp, ViewStyle } from "react-native";
import { colors, radius } from "../../theme";

interface SegmentedProps<T extends string | number> {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  style?: StyleProp<ViewStyle>;
}

/** Choice between a few exclusive options (period, view, language…). */
export function Segmented<T extends string | number>({ options, value, onChange, style }: SegmentedProps<T>) {
  return (
    <View style={[styles.track, style]} accessibilityRole="tablist">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={String(o.value)}
            onPress={() => onChange(o.value)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            style={({ hovered }: any) => [styles.item, active ? styles.active : hovered && styles.hover]}
          >
            <Text style={[styles.text, active && styles.textActive]} numberOfLines={1}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  // Wraps on narrow screens instead of running off the edge.
  track: { flexDirection: "row", flexWrap: "wrap", maxWidth: "100%", backgroundColor: colors.surfaceMuted, borderRadius: radius.md, padding: 3, alignSelf: "flex-start" },
  item: { paddingVertical: 6, paddingHorizontal: 12, borderRadius: radius.sm },
  hover: { backgroundColor: colors.primarySoft },
  active: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, paddingVertical: 5, paddingHorizontal: 11 },
  text: { fontSize: 13, color: colors.textSecondary, fontWeight: "500" },
  textActive: { color: colors.text, fontWeight: "600" },
});
