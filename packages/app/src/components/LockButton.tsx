import React from "react";
import { Platform, TouchableOpacity, View, StyleSheet } from "react-native";
import { lockNow, vaultExists } from "../adapters/localStorage/vault";
import { t } from "../i18n";
import { colors } from "../theme";

/** Padlock drawn with Views (no image asset); locks the encrypted data. Web only. */
export function LockButton({ tintColor }: { tintColor?: string }) {
  if (Platform.OS !== "web" || !vaultExists()) return null;
  const color = tintColor ?? colors.text;
  return (
    <TouchableOpacity
      onPress={() => lockNow()}
      style={styles.button}
      accessibilityRole="button"
      accessibilityLabel={t("vault.lock")}
      testID="lock-button"
    >
      <View style={[styles.shackle, { borderColor: color }]} />
      <View style={[styles.body, { backgroundColor: color }]} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: { paddingHorizontal: 16, paddingVertical: 10, alignItems: "center" },
  shackle: { width: 12, height: 9, borderWidth: 2.5, borderBottomWidth: 0, borderTopLeftRadius: 6, borderTopRightRadius: 6 },
  body: { width: 18, height: 12, borderRadius: 2 },
});
