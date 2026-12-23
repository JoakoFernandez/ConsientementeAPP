import React from "react";
import { ActivityIndicator, View, StyleSheet } from "react-native";
import { colors, useRawColors, ColorName } from "../../theme";

/** ActivityIndicator draws with an SVG stroke, which needs a raw colour rather than a CSS variable. */
export function Spinner({ size = "small", tone = "primary" }: { size?: "small" | "large"; tone?: ColorName }) {
  return <ActivityIndicator size={size} color={useRawColors()[tone]} />;
}

/** Full-screen loading state. */
export function LoadingScreen() {
  return (
    <View style={styles.center}>
      <Spinner size="large" />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: colors.background },
});
