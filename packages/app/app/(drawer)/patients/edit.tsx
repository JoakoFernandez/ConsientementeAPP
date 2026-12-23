import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet } from "react-native";
import { useLocalSearchParams, useRouter, useNavigation } from "expo-router";
import { Patient } from "@consientemente/core";
import { usePatientStore } from "../../../src/stores/patientStore";
import { PatientForm, PatientFormData } from "../../../src/components/PatientForm";
import { attempt } from "../../../src/utils/errors";
import { t } from "../../../src/i18n";
import { setDocumentTitle } from "../../../src/utils/documentTitle";
import { colors } from "../../../src/theme";
import { LoadingScreen } from "../../../src/components/ui/Spinner";

export default function EditPatient() {
  const router = useRouter();
  const navigation = useNavigation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { getById, update } = usePatientStore();
  // The patient this screen loaded; drawer screens stay mounted, so it is checked against `id`.
  const [initial, setInitial] = useState<{ id: string; patient: Patient | null } | null>(null);

  useEffect(() => {
    let current = true;
    setInitial(null);
    if (!id) return;
    getById(id)
      .then((p) => {
        if (!current) return;
        setInitial({ id, patient: p });
        if (p) {
          navigation.setOptions({ title: `${t("patient.editTitle")}: ${p.name}` });
          setDocumentTitle(`${t("patient.editTitle")}: ${p.name}`);
        }
      })
      .catch(() => current && setInitial({ id, patient: null }));
    return () => {
      current = false;
    };
  }, [id]);

  async function handleSubmit(data: PatientFormData) {
    const saved = await attempt(() => update({ id, data }), t("feedback.patientSaved"));
    if (saved) router.replace(`/(drawer)/patients/${id}`);
  }

  if (!id || !initial || initial.id !== id) return <LoadingScreen />;
  if (!initial.patient) {
    return (
      <View style={styles.center}>
        <Text style={styles.notFound}>{t("patient.notFound")}</Text>
      </View>
    );
  }

  // key={id}: a different patient always gets a fresh form (never the previous patient's fields).
  return <PatientForm key={id} initial={initial.patient} onSubmit={handleSubmit} onCancel={() => router.replace(`/(drawer)/patients/${id}`)} />;
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: colors.background },
  notFound: { color: colors.textSecondary, fontSize: 16 },
});
