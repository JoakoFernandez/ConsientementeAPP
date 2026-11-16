import React, { useEffect, useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { t } from "../i18n";
import { colors, radius } from "../theme";
import { getDesktop } from "../utils/desktop";

/**
 * Desktop only: once a new version has been downloaded in the background, offers to restart now.
 * Otherwise it installs by itself the next time the app is closed.
 */
export function UpdateBanner() {
  const [version, setVersion] = useState<string | null>(null);
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    const desktop = getDesktop();
    if (!desktop) return;
    return desktop.updates.onStatus((status) => {
      if (status.state === "downloaded") setVersion(status.version);
    });
  }, []);

  if (!version) return null;
  return (
    <View style={styles.banner}>
      <Text style={styles.text}>{t("update.ready", { version })}</Text>
      <TouchableOpacity
        style={styles.button}
        disabled={installing}
        onPress={() => {
          setInstalling(true);
          getDesktop()?.updates.install();
        }}
      >
        <Text style={styles.buttonText}>{installing ? t("update.installing") : t("update.restart")}</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: radius.md,
    backgroundColor: colors.infoLight, paddingHorizontal: radius.lg, paddingVertical: radius.sm,
  },
  text: { flex: 1, minWidth: 200, color: colors.infoText, fontSize: 14, fontWeight: "600" },
  button: { backgroundColor: colors.primary, borderRadius: radius.sm, paddingHorizontal: 14, paddingVertical: 8 },
  buttonText: { color: colors.white, fontWeight: "700" },
});
