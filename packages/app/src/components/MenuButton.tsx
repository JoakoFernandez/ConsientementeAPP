import React from "react";
import { TouchableOpacity, View, StyleSheet } from "react-native";
import { useNavigation } from "expo-router";
import type { DrawerNavigationProp } from "@react-navigation/drawer";
import { t } from "../i18n";
import { colors } from "../theme";

// Drawn with Views instead of the drawer's PNG icon: the image asset can fail to load in some
// browsers/builds, which left the header without a visible menu button.
export function MenuButton({ tintColor }: { tintColor?: string }) {
  const navigation = useNavigation<DrawerNavigationProp<Record<string, object | undefined>>>();
  const color = tintColor ?? colors.text;
  return (
    <TouchableOpacity
      onPress={() => navigation.toggleDrawer()}
      style={styles.button}
      accessibilityRole="button"
      accessibilityLabel={t("nav.openMenu")}
      testID="menu-button"
    >
      {[0, 1, 2].map((i) => (
        <View key={i} style={[styles.bar, { backgroundColor: color }]} />
      ))}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: { paddingHorizontal: 16, paddingVertical: 12, justifyContent: "center", gap: 4 },
  bar: { width: 22, height: 2.5, borderRadius: 2 },
});
