import React, { useState } from "react";
import { Pressable, Text, StyleSheet, View, StyleProp, ViewStyle } from "react-native";
import { colors, radius, ColorName } from "../../theme";
import { Icon, IconName } from "./Icon";
import { Spinner } from "./Spinner";

type Variant = "primary" | "secondary" | "ghost" | "danger";

interface ButtonProps {
  label: string;
  onPress: () => unknown;
  variant?: Variant;
  size?: "sm" | "md";
  icon?: IconName;
  disabled?: boolean;
  /** Forced busy state; otherwise the button is busy while a returned promise is pending. */
  busy?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  accessibilityLabel?: string;
}

const FG: Record<Variant, ColorName> = { primary: "onPrimary", secondary: "text", ghost: "primaryDark", danger: "onPrimary" };

/**
 * The one button of the app. While the action it starts is running it shows a spinner and
 * ignores further presses, so a double click cannot save twice.
 */
export function Button({ label, onPress, variant = "primary", size = "md", icon, disabled, busy, style, testID, accessibilityLabel }: ButtonProps) {
  const [running, setRunning] = useState(false);
  const isBusy = busy ?? running;
  const inactive = disabled || isBusy;
  const fg = colors[FG[variant]];

  async function handlePress() {
    if (inactive) return;
    const result = onPress();
    if (result instanceof Promise) {
      setRunning(true);
      try {
        await result;
      } finally {
        setRunning(false);
      }
    }
  }

  return (
    <Pressable
      onPress={handlePress}
      disabled={inactive}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: inactive, busy: isBusy }}
      style={({ pressed, hovered }: any) => [
        styles.base,
        size === "sm" ? styles.sm : styles.md,
        styles[variant],
        (hovered || pressed) && !inactive && hoverStyles[variant],
        pressed && !inactive && styles.pressed,
        disabled && styles.disabled,
        style,
      ]}
    >
      <View style={[styles.content, isBusy && styles.hidden]}>
        {icon && <Icon name={icon} size={size === "sm" ? 14 : 16} color={fg} />}
        <Text style={[styles.label, size === "sm" && styles.labelSm, { color: fg }]} numberOfLines={1}>
          {label}
        </Text>
      </View>
      {isBusy && (
        <View style={styles.spinner}>
          <Spinner tone={FG[variant]} />
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { borderRadius: radius.md, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "transparent" },
  md: { paddingVertical: 10, paddingHorizontal: 16, minHeight: 40 },
  sm: { paddingVertical: 6, paddingHorizontal: 10, minHeight: 32 },
  primary: { backgroundColor: colors.primary },
  secondary: { backgroundColor: colors.surface, borderColor: colors.borderStrong },
  ghost: { backgroundColor: "transparent" },
  danger: { backgroundColor: colors.danger },
  pressed: { transform: [{ scale: 0.98 }] },
  disabled: { opacity: 0.45 },
  content: { flexDirection: "row", alignItems: "center", gap: 6 },
  hidden: { opacity: 0 },
  spinner: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center" },
  label: { fontSize: 14, fontWeight: "600" },
  labelSm: { fontSize: 13 },
});

const hoverStyles = StyleSheet.create({
  primary: { backgroundColor: colors.primaryDark },
  secondary: { backgroundColor: colors.surfaceMuted },
  ghost: { backgroundColor: colors.primarySoft },
  danger: { opacity: 0.9 },
});
