import React, { useState } from "react";
import { View, Text, StyleSheet, ScrollView } from "react-native";
import { useRouter } from "expo-router";
import { useClinicStore } from "../src/stores/clinicStore";
import { attempt } from "../src/utils/errors";
import { t } from "../src/i18n";
import { colors, radius, type, floatingShadow } from "../src/theme";
import { Field } from "../src/components/ui/Field";
import { Button } from "../src/components/ui/Button";

export default function Setup() {
  const router = useRouter();
  const { save } = useClinicStore();
  const [clinicName, setClinicName] = useState("");
  const [psychologistName, setPsychologistName] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function handleStart() {
    if (!clinicName.trim()) return setError(t("setup.required"));
    setError(null);
    const saved = await attempt(() => save({ clinicName, psychologistName }));
    if (saved) router.replace("/(drawer)/dashboard");
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.card}>
        <Text style={styles.wordmark}>Consientemente</Text>
        <Text style={styles.title}>{t("setup.title")}</Text>
        <Text style={styles.subtitle}>{t("setup.subtitle")}</Text>
        <View style={styles.form}>
          <Field label={`${t("setup.clinicName")} *`} value={clinicName} onChangeText={setClinicName} placeholder={t("setup.clinicNamePlaceholder")} error={error} />
          <Field
            label={t("setup.psychologistName")}
            value={psychologistName}
            onChangeText={setPsychologistName}
            placeholder={t("setup.psychologistPlaceholder")}
            onSubmitEditing={handleStart}
          />
          <Button label={t("setup.start")} onPress={handleStart} style={styles.start} />
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { flexGrow: 1, justifyContent: "center", padding: 16 },
  card: {
    width: "100%", maxWidth: 420, alignSelf: "center", backgroundColor: colors.surface, borderRadius: radius.xl,
    padding: 28, borderWidth: 1, borderColor: colors.border, ...floatingShadow,
  },
  wordmark: { fontSize: 15, fontWeight: "600", color: colors.primaryDark, letterSpacing: 0.2, marginBottom: 20 },
  title: { ...type.title, fontSize: 20, color: colors.text },
  subtitle: { fontSize: 14, color: colors.textSecondary, marginTop: 6, lineHeight: 20 },
  form: { gap: 14, marginTop: 20 },
  start: { marginTop: 4, minHeight: 44 },
});
