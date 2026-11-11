import { useEffect } from "react";
import { Drawer } from "expo-router/drawer";
import { useClinicStore } from "../../src/stores/clinicStore";
import { t } from "../../src/i18n";
import { colors } from "../../src/theme";
import { MenuButton } from "../../src/components/MenuButton";
import { LockButton } from "../../src/components/LockButton";
import { setDocumentTitle } from "../../src/utils/documentTitle";

// i18n key of each screen's title (header, drawer label and browser tab).
const SCREEN_TITLES: Record<string, string> = {
  dashboard: "nav.dashboard",
  calendar: "nav.calendar",
  "patients/index": "nav.patients",
  "patients/new": "patient.newTitle",
  "patients/edit": "patient.editTitle",
  "patients/[id]": "nav.patients",
  "payments/index": "nav.payments",
  reminders: "nav.reminders",
  reports: "nav.reports",
  help: "nav.help",
  settings: "nav.settings",
};

export default function DrawerLayout() {
  // Screens can be opened directly (browser reload / deep link), skipping app/index.tsx which
  // normally loads the practice profile; make sure it is loaded for every screen.
  useEffect(() => {
    if (!useClinicStore.getState().profile) useClinicStore.getState().load();
  }, []);

  return (
    <Drawer
      // expo-router does not sync the browser tab title; mirror each screen's title on focus.
      // Patient screens refine it with the patient's name once loaded.
      screenListeners={({ route }) => ({
        focus: () => setDocumentTitle(SCREEN_TITLES[route.name] ? t(SCREEN_TITLES[route.name]) : null),
      })}
      screenOptions={{
        drawerActiveTintColor: colors.primary,
        drawerInactiveTintColor: colors.textSecondary,
        drawerActiveBackgroundColor: colors.primarySoft,
        drawerStyle: { backgroundColor: colors.surface },
        headerStyle: { backgroundColor: colors.primary },
        headerTintColor: colors.white,
        sceneContainerStyle: { backgroundColor: colors.background },
        drawerLabelStyle: { fontWeight: "600" },
        headerLeft: ({ tintColor }) => <MenuButton tintColor={tintColor} />,
        headerRight: ({ tintColor }) => <LockButton tintColor={tintColor} />,
      }}
    >
      <Drawer.Screen name="dashboard" options={{ title: t("nav.dashboard"), drawerLabel: t("nav.dashboard") }} />
      <Drawer.Screen name="calendar" options={{ title: t("nav.calendar"), drawerLabel: t("nav.calendar") }} />
      <Drawer.Screen name="patients/index" options={{ title: t("nav.patients"), drawerLabel: t("nav.patients") }} />
      <Drawer.Screen name="patients/new" options={{ title: t("patient.newTitle"), drawerItemStyle: { display: "none" } }} />
      <Drawer.Screen name="patients/edit" options={{ title: t("patient.editTitle"), drawerItemStyle: { display: "none" } }} />
      <Drawer.Screen name="patients/[id]" options={{ title: t("nav.patients"), drawerItemStyle: { display: "none" } }} />
      <Drawer.Screen name="payments/index" options={{ title: t("nav.payments"), drawerLabel: t("nav.payments") }} />
      <Drawer.Screen name="reminders" options={{ title: t("nav.reminders"), drawerLabel: t("nav.reminders") }} />
      <Drawer.Screen name="reports" options={{ title: t("nav.reports"), drawerLabel: t("nav.reports") }} />
      <Drawer.Screen name="help" options={{ title: t("nav.help"), drawerLabel: t("nav.help") }} />
      <Drawer.Screen name="settings" options={{ title: t("nav.settings"), drawerLabel: t("nav.settings") }} />
    </Drawer>
  );
}
