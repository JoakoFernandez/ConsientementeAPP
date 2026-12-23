import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet } from "react-native";
import { Button } from "./ui/Button";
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
      <Button
        size="sm"
        label={t("update.restart")}
        busy={installing}
        onPress={async () => {
          setInstalling(true);
          try {
            await getDesktop()?.updates.install();
          } finally {
            // If the restart did not happen, let the professional try again.
            setTimeout(() => setInstalling(false), 15000);
          }
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: radius.md,
    backgroundColor: colors.infoLight, paddingHorizontal: 16, paddingVertical: 8,
    borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  text: { flex: 1, minWidth: 200, color: colors.infoText, fontSize: 14, fontWeight: "500" },
});
