import { useEffect } from "react";
import { Platform } from "react-native";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { colors, themeCss, useScheme } from "../src/theme";
import { VaultGate } from "../src/components/VaultGate";
import { UpdateBanner } from "../src/components/UpdateBanner";
import { ToastHost, toast } from "../src/components/ui/Toast";
import { DialogHost } from "../src/components/ui/Dialog";
import { onPersistError } from "../src/adapters/localStorage/vault";
import { useLanguage, t } from "../src/i18n";
import { useSettingsStore } from "../src/stores/settingsStore";

/** Web: defines the colour variables once and applies the Appearance setting to <html>. */
function useWebTheme() {
  const appearance = useSettingsStore((s) => s.appearance);
  useEffect(() => {
    if (Platform.OS !== "web" || typeof document === "undefined") return;
    let style = document.getElementById("consientemente-theme");
    if (!style) {
      style = document.createElement("style");
      style.id = "consientemente-theme";
      document.head.appendChild(style);
    }
    style.textContent = themeCss();
  }, []);
  useEffect(() => {
    if (Platform.OS !== "web" || typeof document === "undefined") return;
    if (appearance === "system") document.documentElement.removeAttribute("data-theme");
    else document.documentElement.setAttribute("data-theme", appearance);
  }, [appearance]);
}

export default function RootLayout() {
  // Screen titles and drawer labels are read once per mount; re-mount them when the language changes.
  const language = useLanguage((s) => s.language);
  const scheme = useScheme();
  useWebTheme();
  // A change that could not be stored (browser storage full) must not pass silently.
  useEffect(() => onPersistError(() => toast(t("errors.persistFailed"), { kind: "error" })), []);

  return (
    <>
      <StatusBar style={scheme === "dark" ? "light" : "dark"} />
      <UpdateBanner />
      <VaultGate>
        <Stack key={language} screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
          <Stack.Screen name="(drawer)" />
        </Stack>
      </VaultGate>
      <ToastHost />
      <DialogHost />
    </>
  );
}
