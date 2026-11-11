import React, { useEffect, useState } from "react";
import { Modal, View, Text, TextInput, TouchableOpacity, ScrollView, StyleSheet, KeyboardAvoidingView, Platform } from "react-native";
import { Patient, SessionType } from "@consientemente/core";
import { t } from "../i18n";
import { showAlert } from "../utils/alert";
import { colors, radius, cardShadow } from "../theme";
import { toDateText, parseDateText } from "../utils/date";
import { currencySymbol, formatCurrency, parseAmount } from "../utils/formatters";
import { useSessionTypeStore } from "../stores/sessionTypeStore";
import { useClinicStore } from "../stores/clinicStore";

export interface SessionFormInput {
  patientId: string;
  date: Date;
  duration: number;
  notes?: string;
  typeId?: string | null;
  /** null = the patient's own fee. */
  fee?: number | null;
  videoLink?: string;
}

interface SessionFormModalProps {
  visible: boolean;
  patients: Patient[];
  selectedPatient?: Patient | null;
  initialDate: Date;
  onClose: () => void;
  onCreate: (input: SessionFormInput) => Promise<void>;
}

const TIME_RE = /^([01]?\d|2[0-3]):([0-5]\d)$/;

function addDays(date: Date, days: number): string {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return toDateText(d);
}

export function SessionFormModal({
  visible,
  patients,
  selectedPatient,
  initialDate,
  onClose,
  onCreate,
}: SessionFormModalProps) {
  const [patientId, setPatientId] = useState<string>("");
  const [dateText, setDateText] = useState(toDateText(initialDate));
  const [timeText, setTimeText] = useState("09:00");
  const [duration, setDuration] = useState("50");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const { types, load: loadTypes } = useSessionTypeStore();
  const defaultVideoLink = useClinicStore((s) => s.profile?.defaultVideoLink ?? "");
  const [typeId, setTypeId] = useState<string | null>(null);
  const [feeText, setFeeText] = useState("");
  const [videoLink, setVideoLink] = useState("");
  const activeTypes = types.filter((ty) => ty.isActive);
  const selectedType = types.find((ty) => ty.id === typeId) ?? null;

  useEffect(() => {
    if (visible) {
      setPatientId(selectedPatient?.id ?? "");
      setDateText(toDateText(initialDate));
      setTimeText("09:00");
      setDuration("50");
      setNotes("");
      setTypeId(null);
      setFeeText("");
      setVideoLink("");
      loadTypes();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  // Choosing a type fills its duration, its fee (if it has one) and, for online types, the default link.
  function chooseType(type: SessionType) {
    if (type.id === typeId) {
      setTypeId(null);
      return;
    }
    setTypeId(type.id);
    setDuration(String(type.duration));
    setFeeText(type.fee > 0 ? String(type.fee) : "");
    setVideoLink(type.isOnline ? videoLink || defaultVideoLink : "");
  }

  function reset() {
    setPatientId(selectedPatient?.id ?? "");
    setDateText(toDateText(initialDate));
    setTimeText("09:00");
    setDuration("50");
    setNotes("");
  }

  function close() {
    reset();
    onClose();
  }

  async function handleSave() {
    const pId = patientId || selectedPatient?.id || "";
    if (!pId) {
      showAlert(t("common.error"), t("session.needPatient"));
      return;
    }
    const numDate = parseDateText(dateText);
    const tMatch = TIME_RE.exec(timeText.trim());
    if (!numDate) {
      showAlert(t("common.error"), t("session.invalidDate"));
      return;
    }
    if (!tMatch) {
      showAlert(t("common.error"), t("patient.invalidTime"));
      return;
    }
    const dur = parseInt(duration, 10);
    if (!duration || Number.isNaN(dur) || dur <= 0 || dur > 999) {
      showAlert(t("common.error"), t("session.invalidDuration"));
      return;
    }
    const fee = feeText.trim() === "" ? null : parseAmount(feeText);
    if (fee !== null && (Number.isNaN(fee) || fee < 0)) {
      showAlert(t("common.error"), t("patient.invalidAmount"));
      return;
    }
    const link = selectedType?.isOnline ? videoLink.trim() : "";
    if (link && !/^https:\/\/\S+$/.test(link)) {
      showAlert(t("common.error"), t("sessionType.invalidLink"));
      return;
    }
    numDate.setHours(parseInt(tMatch[1], 10), parseInt(tMatch[2], 10), 0, 0);
    setSaving(true);
    try {
      await onCreate({ patientId: pId, date: numDate, duration: dur, notes, typeId, fee, videoLink: link });
      close();
    } catch (e: any) {
      showAlert(t("common.error"), e?.message || String(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.overlay}>
        <View style={styles.card}>
          <ScrollView>
          <Text style={styles.title}>{t("session.new")}</Text>

          {!selectedPatient && (
            <>
              <Text style={styles.label}>{t("session.selectPatient")} *</Text>
              <ScrollView style={styles.pickerList} nestedScrollEnabled>

                {patients.filter((p) => p.isActive).map((p) => (
                  <TouchableOpacity
                    key={p.id}
                    style={[styles.patientRow, patientId === p.id && styles.patientRowActive]}
                    onPress={() => setPatientId(p.id)}
                  >
                    <Text style={[styles.patientRowText, patientId === p.id && styles.patientRowTextActive]}>
                      {p.name}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </>
          )}

          {activeTypes.length > 0 && (
            <>
              <Text style={styles.label}>{t("sessionType.type")}</Text>
              <View style={styles.typeRow}>
                {activeTypes.map((ty) => (
                  <TouchableOpacity
                    key={ty.id}
                    style={[styles.typeChip, typeId === ty.id && styles.typeChipActive]}
                    onPress={() => chooseType(ty)}
                  >
                    <Text style={[styles.typeChipText, typeId === ty.id && styles.typeChipTextActive]}>
                      {ty.name} · {ty.duration}′{ty.fee > 0 ? ` · ${formatCurrency(ty.fee)}` : ""}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </>
          )}

          <Text style={styles.label}>{t("session.date")} *</Text>
          <View style={styles.quickRow}>
            <TouchableOpacity style={styles.quickBtn} onPress={() => setDateText(addDays(initialDate, 0))}>
              <Text style={styles.quickBtnText}>{t("session.today")}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.quickBtn} onPress={() => setDateText(addDays(initialDate, 1))}>
              <Text style={styles.quickBtnText}>{t("session.tomorrow")}</Text>
            </TouchableOpacity>
          </View>
          <TextInput
            style={styles.input}
            value={dateText}
            onChangeText={(v) => setDateText(v.replace(/[^\d/]/g, ""))}
            placeholder="DD/MM/YYYY"
            placeholderTextColor={colors.textMuted}
          />

          <View style={styles.row}>
            <View style={styles.rowItem}>
              <Text style={styles.label}>{t("patient.time")} *</Text>
              <TextInput
                style={styles.input}
                value={timeText}
                onChangeText={(v) => setTimeText(v.replace(/[^\d:]/g, ""))}
                placeholder="HH:MM"
                placeholderTextColor={colors.textMuted}
              />
            </View>
            <View style={styles.rowItem}>
              <Text style={styles.label}>{t("session.duration")} *</Text>
              <TextInput
                style={styles.input}
                value={duration}
                onChangeText={(v) => setDuration(v.replace(/[^\d]/g, ""))}
                keyboardType="numeric"
                placeholderTextColor={colors.textMuted}
              />
            </View>
          </View>

          <Text style={styles.label}>
            {t("sessionType.sessionFee")} ({currencySymbol()})
          </Text>
          <TextInput
            style={styles.input}
            value={feeText}
            onChangeText={(v) => setFeeText(v.replace(/[^\d.,]/g, ""))}
            keyboardType="numeric"
            placeholder={t("sessionType.sessionFeeHint")}
            placeholderTextColor={colors.textMuted}
          />

          {selectedType?.isOnline && (
            <>
              <Text style={styles.label}>{t("sessionType.videoLink")}</Text>
              <TextInput
                style={styles.input}
                value={videoLink}
                onChangeText={setVideoLink}
                autoCapitalize="none"
                placeholder="https://meet.google.com/…"
                placeholderTextColor={colors.textMuted}
              />
            </>
          )}

          <Text style={styles.label}>{t("patient.notes")}</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            value={notes}
            onChangeText={setNotes}
            multiline
            numberOfLines={2}
            placeholderTextColor={colors.textMuted}
          />

          <View style={styles.btnRow}>
            <TouchableOpacity style={[styles.btn, styles.cancelBtn]} onPress={close}>
              <Text style={styles.cancelText}>{t("common.cancel")}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.btn, styles.saveBtn, saving && styles.saveBtnDisabled]}
              onPress={handleSave}
              disabled={saving}
            >
              <Text style={styles.saveText}>{t("common.save")}</Text>
            </TouchableOpacity>
          </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(62,54,46,0.45)",
    justifyContent: "center",
    padding: radius.lg,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: radius.lg,
    maxHeight: "88%",
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
    ...cardShadow,
  },
  title: { fontSize: 18, fontWeight: "700", color: colors.text, marginBottom: radius.md },
  label: { fontSize: 13, fontWeight: "600", color: colors.textSecondary, marginBottom: 4, marginTop: 6 },
  input: {
    backgroundColor: colors.surfaceSoft,
    borderRadius: radius.sm,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 15,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.text,
  },
  textArea: { minHeight: 60, textAlignVertical: "top" },
  row: { flexDirection: "row", gap: 10 },
  rowItem: { flex: 1 },
  quickRow: { flexDirection: "row", gap: 8, marginBottom: 6 },
  quickBtn: {
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  quickBtnText: { color: colors.primaryDark, fontSize: 13, fontWeight: "700" },
  pickerList: { maxHeight: 180 },
  typeRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: 4 },
  typeChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.sm, backgroundColor: colors.surfaceMuted },
  typeChipActive: { backgroundColor: colors.primary },
  typeChipText: { fontSize: 13, color: colors.textSecondary, fontWeight: "600" },
  typeChipTextActive: { color: colors.white },
  patientRow: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceMuted,
    marginBottom: 4,
  },
  patientRowActive: { backgroundColor: colors.primaryLight },
  patientRowText: { fontSize: 14, color: colors.text },
  patientRowTextActive: { color: colors.primaryDark, fontWeight: "700" },
  btnRow: { flexDirection: "row", gap: 10, marginTop: 18 },
  btn: { flex: 1, paddingVertical: 12, borderRadius: radius.md, alignItems: "center" },
  cancelBtn: { backgroundColor: colors.surfaceMuted },
  cancelText: { color: colors.textSecondary, fontWeight: "600", fontSize: 15 },
  saveBtn: { backgroundColor: colors.primary, ...cardShadow },
  saveBtnDisabled: { opacity: 0.6 },
  saveText: { color: colors.white, fontWeight: "700", fontSize: 15 },
});