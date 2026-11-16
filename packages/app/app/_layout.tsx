import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { colors } from "../src/theme";
import { VaultGate } from "../src/components/VaultGate";
import { UpdateBanner } from "../src/components/UpdateBanner";
import { useLanguage } from "../src/i18n";

export default function RootLayout() {
  // Screen titles and drawer labels are read once per mount; re-mount them when the language changes.
  const language = useLanguage((s) => s.language);
  return (
    <>
      <StatusBar style="dark" backgroundColor={colors.background} />
      <UpdateBanner />
      <VaultGate>
        <Stack key={language} screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
          <Stack.Screen name="(drawer)" />
        </Stack>
      </VaultGate>
    </>
  );
}
