import React, { useEffect, useRef } from "react";
import { Animated, Easing, Pressable, Text, View, StyleSheet } from "react-native";
import { create } from "zustand";
import { colors, radius, floatingShadow } from "../../theme";
import { Icon } from "./Icon";
import { t } from "../../i18n";

type ToastKind = "success" | "error" | "info";

interface ToastItem {
  id: number;
  message: string;
  kind: ToastKind;
  action?: { label: string; onPress: () => unknown };
}

const useToasts = create<{ items: ToastItem[] }>(() => ({ items: [] }));
let nextId = 1;

function dismiss(id: number) {
  useToasts.setState((s) => ({ items: s.items.filter((t) => t.id !== id) }));
}

/**
 * Short confirmation at the bottom of the screen ("Pago registrado"). With an `action` (usually
 * "Deshacer") it stays longer. Errors stay until closed.
 */
export function toast(message: string, options: { kind?: ToastKind; action?: ToastItem["action"] } = {}): void {
  const item: ToastItem = { id: nextId++, message, kind: options.kind ?? "success", action: options.action };
  useToasts.setState((s) => ({ items: [...s.items.slice(-2), item] }));
  if (item.kind !== "error") setTimeout(() => dismiss(item.id), item.action ? 7000 : 3500);
}

const ICON = { success: "check-circle", error: "alert-circle", info: "info" } as const;
const TONE = { success: colors.successText, error: colors.dangerText, info: colors.infoText };

function ToastView({ item }: { item: ToastItem }) {
  const enter = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(enter, { toValue: 1, duration: 220, easing: Easing.out(Easing.exp), useNativeDriver: false }).start();
  }, []);
  return (
    <Animated.View
      accessibilityRole="alert"
      style={[
        styles.toast,
        { opacity: enter, transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] },
      ]}
    >
      <Icon name={ICON[item.kind]} size={18} color={TONE[item.kind]} />
      <Text style={styles.message}>{item.message}</Text>
      {item.action && (
        <Pressable
          onPress={() => {
            dismiss(item.id);
            item.action!.onPress();
          }}
          accessibilityRole="button"
          style={({ hovered }: any) => [styles.action, hovered && styles.actionHover]}
        >
          <Text style={styles.actionText}>{item.action.label}</Text>
        </Pressable>
      )}
      <Pressable onPress={() => dismiss(item.id)} hitSlop={8} accessibilityRole="button" accessibilityLabel={t("common.close")}>
        <Icon name="x" size={16} color={colors.textMuted} />
      </Pressable>
    </Animated.View>
  );
}

/** Rendered once, above everything (root layout). */
export function ToastHost() {
  const items = useToasts((s) => s.items);
  return (
    <View pointerEvents="box-none" style={styles.host}>
      {items.map((item) => (
        <ToastView key={item.id} item={item} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  host: { position: "absolute", left: 0, right: 0, bottom: 24, alignItems: "center", gap: 8, paddingHorizontal: 16, zIndex: 1000 },
  toast: {
    flexDirection: "row", alignItems: "center", gap: 10, maxWidth: 520, width: "100%",
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.lg,
    paddingVertical: 10, paddingHorizontal: 14, ...floatingShadow,
  },
  message: { flex: 1, fontSize: 14, color: colors.text },
  action: { paddingVertical: 4, paddingHorizontal: 8, borderRadius: radius.sm },
  actionHover: { backgroundColor: colors.primarySoft },
  actionText: { fontSize: 14, fontWeight: "600", color: colors.primaryDark },
});
