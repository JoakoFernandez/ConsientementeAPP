import React, { useCallback, useState } from "react";
import { useFocusEffect, useRouter } from "expo-router";
import { usePatientStore } from "../../../src/stores/patientStore";
import { PatientForm, PatientFormData } from "../../../src/components/PatientForm";
import { attempt } from "../../../src/utils/errors";
import { t } from "../../../src/i18n";

export default function NewPatient() {
  const router = useRouter();
  const { create } = usePatientStore();
  // Drawer screens stay mounted: a fresh form every time the screen is opened, so the previous
  // patient's data is never pre-filled.
  const [formKey, setFormKey] = useState(0);
  useFocusEffect(useCallback(() => setFormKey((k) => k + 1), []));

  async function handleSubmit(data: PatientFormData) {
    const patient = await attempt(() => create(data), t("feedback.patientCreated", { name: data.name }));
    if (patient) router.replace(`/(drawer)/patients/${patient.id}`);
  }

  return <PatientForm key={formKey} onSubmit={handleSubmit} onCancel={() => router.replace("/(drawer)/patients")} />;
}
