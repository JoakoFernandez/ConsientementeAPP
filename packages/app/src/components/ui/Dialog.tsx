import React from "react";
import { Modal, Pressable, Text, View, StyleSheet } from "react-native";
import { create } from "zustand";
import { colors, radius, floatingShadow } from "../../theme";
import { Button } from "./Button";

export interface DialogRequest {
  title: string;
  message?: string;
  okLabel: string;
  /** Absent for a plain notice (single button). */
  cancelLabel?: string;
  destructive?: boolean;
  resolve: (ok: boolean) => void;
}

const useDialogs = create<{ queue: DialogRequest[] }>(() => ({ queue: [] }));

/** Queues an in-app dialog (web replacement for window.alert / window.confirm). */
export function openDialog(request: Omit<DialogRequest, "resolve">): Promise<boolean> {
  return new Promise((resolve) => useDialogs.setState((s) => ({ queue: [...s.queue, { ...request, resolve }] })));
}

function close(ok: boolean) {
  const [current, ...rest] = useDialogs.getState().queue;
  useDialogs.setState({ queue: rest });
  current?.resolve(ok);
}

/** Rendered once in the root layout. */
export function DialogHost() {
  const current = useDialogs((s) => s.queue[0]);
  if (!current) return null;
  return (
    <Modal transparent visible animationType="fade" onRequestClose={() => close(false)}>
      <Pressable style={styles.overlay} onPress={() => close(false)}>
        <Pressable style={styles.card} onPress={() => undefined} accessibilityRole="alert">
          <Text style={styles.title}>{current.title}</Text>
          {current.message ? <Text style={styles.message}>{current.message}</Text> : null}
          <View style={styles.actions}>
            {current.cancelLabel && <Button variant="secondary" label={current.cancelLabel} onPress={() => close(false)} />}
            <Button variant={current.destructive ? "danger" : "primary"} label={current.okLabel} onPress={() => close(true)} />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: colors.overlay, justifyContent: "center", alignItems: "center", padding: 16 },
  card: {
    width: "100%", maxWidth: 420, backgroundColor: colors.surface, borderRadius: radius.xl, padding: 20,
    borderWidth: 1, borderColor: colors.border, ...floatingShadow,
  },
  title: { fontSize: 17, fontWeight: "600", color: colors.text },
  message: { fontSize: 14, color: colors.textSecondary, marginTop: 8, lineHeight: 20 },
  actions: { flexDirection: "row", justifyContent: "flex-end", gap: 8, marginTop: 20 },
});
