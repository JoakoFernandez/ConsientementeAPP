import { useEffect } from "react";
import { Text, View, StyleSheet, useWindowDimensions } from "react-native";
import { Drawer } from "expo-router/drawer";
import { DrawerContentScrollView, DrawerItemList, DrawerContentComponentProps } from "@react-navigation/drawer";
import { useClinicStore } from "../../src/stores/clinicStore";
import { t } from "../../src/i18n";
import { colors, radius } from "../../src/theme";
import { MenuButton } from "../../src/components/MenuButton";
import { LockButton } from "../../src/components/LockButton";
import { Icon, IconName } from "../../src/components/ui/Icon";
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

/** Wide windows (desktop app, laptop browser) keep the menu open beside the content. */
const PERMANENT_MIN_WIDTH = 1024;

function DrawerContent(props: DrawerContentComponentProps) {
  const profile = useClinicStore((s) => s.profile);
  return (
    <DrawerContentScrollView {...props} contentContainerStyle={styles.drawerScroll}>
      <View style={styles.brand}>
        <Text style={styles.wordmark}>Consientemente</Text>
        {profile?.clinicName ? <Text style={styles.clinic} numberOfLines={1}>{profile.clinicName}</Text> : null}
      </View>
      <DrawerItemList {...props} />
    </DrawerContentScrollView>
  );
}

const icon = (name: IconName) => ({ color, size }: { color: string; size: number }) => <Icon name={name} color={color} size={size - 4} />;

export default function DrawerLayout() {
  const { width } = useWindowDimensions();
  const permanent = width >= PERMANENT_MIN_WIDTH;

  // Screens can be opened directly (browser reload / deep link), skipping app/index.tsx which
  // normally loads the practice profile; make sure it is loaded for every screen.
  useEffect(() => {
    if (!useClinicStore.getState().profile) useClinicStore.getState().load();
  }, []);

  const hidden = { drawerItemStyle: { display: "none" as const } };
  return (
    <Drawer
      drawerContent={(props) => <DrawerContent {...props} />}
      // expo-router does not sync the browser tab title; mirror each screen's title on focus.
      // Patient screens refine it with the patient's name once loaded.
      screenListeners={({ route }) => ({
        focus: () => setDocumentTitle(SCREEN_TITLES[route.name] ? t(SCREEN_TITLES[route.name]) : null),
      })}
      screenOptions={{
        drawerType: permanent ? "permanent" : "front",
        drawerActiveTintColor: colors.primaryDark,
        drawerInactiveTintColor: colors.textSecondary,
        drawerActiveBackgroundColor: colors.primarySoft,
        drawerStyle: { backgroundColor: colors.surfaceSoft, borderRightColor: colors.border, borderRightWidth: 1, width: 232 },
        drawerItemStyle: { borderRadius: radius.md, marginVertical: 1 },
        drawerLabelStyle: { fontWeight: "500", fontSize: 14, marginLeft: -16 },
        headerStyle: { backgroundColor: colors.background, borderBottomColor: colors.border, borderBottomWidth: 1, elevation: 0, shadowOpacity: 0 },
        headerTitleStyle: { fontSize: 17, fontWeight: "600", color: colors.text },
        headerTintColor: colors.text,
        sceneContainerStyle: { backgroundColor: colors.background },
        headerLeft: permanent ? () => <View style={styles.headerSpacer} /> : ({ tintColor }) => <MenuButton tintColor={tintColor} />,
        headerRight: ({ tintColor }) => <LockButton tintColor={tintColor} />,
      }}
    >
      <Drawer.Screen name="dashboard" options={{ title: t("nav.dashboard"), drawerIcon: icon("home") }} />
      <Drawer.Screen name="calendar" options={{ title: t("nav.calendar"), drawerIcon: icon("calendar") }} />
      <Drawer.Screen name="patients/index" options={{ title: t("nav.patients"), drawerIcon: icon("users") }} />
      <Drawer.Screen name="patients/new" options={{ title: t("patient.newTitle"), ...hidden }} />
      <Drawer.Screen name="patients/edit" options={{ title: t("patient.editTitle"), ...hidden }} />
      <Drawer.Screen name="patients/[id]" options={{ title: t("nav.patients"), ...hidden }} />
      <Drawer.Screen name="payments/index" options={{ title: t("nav.payments"), drawerIcon: icon("credit-card") }} />
      <Drawer.Screen name="reminders" options={{ title: t("nav.reminders"), drawerIcon: icon("message-circle") }} />
      <Drawer.Screen name="reports" options={{ title: t("nav.reports"), drawerIcon: icon("bar-chart-2") }} />
      <Drawer.Screen name="settings" options={{ title: t("nav.settings"), drawerIcon: icon("settings") }} />
      <Drawer.Screen name="help" options={{ title: t("nav.help"), drawerIcon: icon("help-circle") }} />
    </Drawer>
  );
}

const styles = StyleSheet.create({
  drawerScroll: { paddingTop: 8 },
  brand: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 20 },
  wordmark: { fontSize: 17, fontWeight: "600", color: colors.text, letterSpacing: -0.2 },
  clinic: { fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  headerSpacer: { width: 8 },
});
