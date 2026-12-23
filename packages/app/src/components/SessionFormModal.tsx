import React, { useEffect, useState } from "react";
import { View, Text, TextInput, Pressable, ScrollView, StyleSheet } from "react-native";
import { Patient, SessionType } from "@consientemente/core";
import { t } from "../i18n";
import { colors, radius } from "../theme";
import { toDateText, parseDateText } from "../utils/date";
import { currencySymbol, formatCurrency, parseAmount } from "../utils/formatters";
import { DEFAULT_SESSION_DURATION } from "../utils/schedule";
import { useSessionTypeStore } from "../stores/sessionTypeStore";
import { useClinicStore } from "../stores/clinicStore";
import { ModalCard } from "./ui/ModalCard";
import { Field, FieldLabel, inputStyle } from "./ui/Field";
import { Button } from "./ui/Button";
import { Icon } from "./ui/Icon";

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
  /** Return false to keep the form open (the user backed out of a warning or saving failed). */
  onCreate: (input: SessionFormInput) => Promise<boolean | void>;
}

const TIME_RE = /^([01]?\d|2[0-3]):([0-5]\d)$/;

function inDays(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return toDateText(d);
}

export function SessionFormModal({ visible, patients, selectedPatient, initialDate, onClose, onCreate }: SessionFormModalProps) {
  const [patientId, setPatientId] = useState<string>("");
  const [query, setQuery] = useState("");
  const [dateText, setDateText] = useState(toDateText(initialDate));
  const [timeText, setTimeText] = useState("09:00");
  const [duration, setDuration] = useState(String(DEFAULT_SESSION_DURATION));
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const { types, load: loadTypes } = useSessionTypeStore();
  const defaultVideoLink = useClinicStore((s) => s.profile?.defaultVideoLink ?? "");
  const [typeId, setTypeId] = useState<string | null>(null);
  const [feeText, setFeeText] = useState("");
  const [videoLink, setVideoLink] = useState("");
  const activeTypes = types.filter((ty) => ty.isActive);
  const selectedType = types.find((ty) => ty.id === typeId) ?? null;
  const matches = patients.filter((p) => p.isActive && p.name.toLowerCase().includes(query.trim().toLowerCase()));

  useEffect(() => {
    if (!visible) return;
    setPatientId(selectedPatient?.id ?? "");
    setQuery("");
    setDateText(toDateText(initialDate));
    setTimeText("09:00");
    setDuration(String(DEFAULT_SESSION_DURATION));
    setNotes("");
    setTypeId(null);
    setFeeText("");
    setVideoLink("");
    setError(null);
    loadTypes();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  // Choosing a type fills its duration, its fee (if it has one) and, for online types, the default link.
  // Choosing it again clears it and goes back to the defaults.
  function chooseType(type: SessionType) {
    if (type.id === typeId) {
      setTypeId(null);
      setDuration(String(DEFAULT_SESSION_DURATION));
      setFeeText("");
      setVideoLink("");
      return;
    }
    setTypeId(type.id);
    setDuration(String(type.duration));
    setFeeText(type.fee > 0 ? String(type.fee) : "");
    setVideoLink(type.isOnline ? videoLink || defaultVideoLink : "");
  }

  async function handleSave() {
    const pId = patientId || selectedPatient?.id || "";
    const numDate = parseDateText(dateText);
    const tMatch = TIME_RE.exec(timeText.trim());
    const dur = parseInt(duration, 10);
    const fee = feeText.trim() === "" ? null : parseAmount(feeText);
    const link = selectedType?.isOnline ? videoLink.trim() : "";
    const problem = !pId
      ? t("session.needPatient")
      : !numDate
        ? t("session.invalidDate")
        : !tMatch
          ? t("patient.invalidTime")
          : Number.isNaN(dur) || dur <= 0 || dur > 999
            ? t("session.invalidDuration")
            : fee !== null && (Number.isNaN(fee) || fee < 0)
              ? t("patient.invalidAmount")
              : link && !/^https:\/\/\S+$/.test(link)
                ? t("sessionType.invalidLink")
                : null;
    setError(problem);
    if (problem || !numDate || !tMatch) return;
    numDate.setHours(parseInt(tMatch[1], 10), parseInt(tMatch[2], 10), 0, 0);
    const ok = await onCreate({ patientId: pId, date: numDate, duration: dur, notes, typeId, fee, videoLink: link });
    if (ok !== false) onClose();
  }

  return (
    <ModalCard
      visible={visible}
      title={t("session.new")}
      subtitle={selectedPatient?.name}
      onClose={onClose}
      footer={
        <>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Button variant="secondary" label={t("common.cancel")} onPress={onClose} />
          <Button label={t("common.save")} onPress={handleSave} testID="session-save" />
        </>
      }
    >
      {!selectedPatient && (
        <View style={styles.group}>
          <FieldLabel>{t("session.selectPatient")}</FieldLabel>
          <View style={styles.searchWrap}>
            <Icon name="search" size={15} color={colors.textMuted} />
            <TextInput style={styles.searchInput} value={query} onChangeText={setQuery} placeholder={t("common.search")} placeholderTextColor={colors.textMuted} />
          </View>
          <ScrollView style={styles.pickerList} nestedScrollEnabled>
            {matches.map((p) => {
              const active = patientId === p.id;
              return (
                <Pressable
                  key={p.id}
                  onPress={() => setPatientId(p.id)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: active }}
                  style={({ hovered }: any) => [styles.patientRow, hovered && styles.patientRowHover, active && styles.patientRowActive]}
                >
                  <Text style={[styles.patientRowText, active && styles.patientRowTextActive]}>{p.name}</Text>
                  {active && <Icon name="check" size={16} color={colors.primaryDark} />}
                </Pressable>
              );
            })}
            {matches.length === 0 && <Text style={styles.empty}>{t("patient.noResults")}</Text>}
          </ScrollView>
        </View>
      )}

      {activeTypes.length > 0 && (
        <View style={styles.group}>
          <FieldLabel>{t("sessionType.type")}</FieldLabel>
          <View style={styles.chips}>
            {activeTypes.map((ty) => (
              <Button
                key={ty.id}
                size="sm"
                variant={typeId === ty.id ? "primary" : "secondary"}
                label={`${ty.name} · ${ty.duration} min${ty.fee > 0 ? ` · ${formatCurrency(ty.fee)}` : ""}`}
                onPress={() => chooseType(ty)}
              />
            ))}
          </View>
        </View>
      )}

      <View style={styles.group}>
        <View style={styles.dateLabelRow}>
          <FieldLabel>{t("session.date")}</FieldLabel>
          <View style={styles.chips}>
            <Button size="sm" variant="ghost" label={t("session.today")} onPress={() => setDateText(inDays(0))} />
            <Button size="sm" variant="ghost" label={t("session.tomorrow")} onPress={() => setDateText(inDays(1))} />
          </View>
        </View>
        <TextInput
          style={inputStyle}
          value={dateText}
          onChangeText={(v) => setDateText(v.replace(/[^\d/]/g, ""))}
          placeholder={t("common.datePlaceholder")}
          placeholderTextColor={colors.textMuted}
          accessibilityLabel={t("session.date")}
        />
      </View>

      <View style={styles.row}>
        <Field containerStyle={styles.flex} label={t("patient.time")} value={timeText} onChangeText={(v) => setTimeText(v.replace(/[^\d:]/g, ""))} placeholder={t("common.timePlaceholder")} />
        <Field containerStyle={styles.flex} label={`${t("session.duration")} (min)`} value={duration} onChangeText={(v) => setDuration(v.replace(/[^\d]/g, ""))} keyboardType="numeric" />
      </View>

      <Field
        label={`${t("sessionType.sessionFee")} (${currencySymbol()})`}
        value={feeText}
        onChangeText={(v) => setFeeText(v.replace(/[^\d.,]/g, ""))}
        keyboardType="numeric"
        placeholder={t("sessionType.sessionFeeHint")}
      />

      {selectedType?.isOnline && (
        <Field label={t("sessionType.videoLink")} value={videoLink} onChangeText={setVideoLink} autoCapitalize="none" placeholder="https://meet.google.com/…" />
      )}

      <Field label={t("patient.notes")} value={notes} onChangeText={setNotes} multiline numberOfLines={2} />
    </ModalCard>
  );
}

const styles = StyleSheet.create({
  group: { gap: 6 },
  flex: { flex: 1 },
  row: { flexDirection: "row", gap: 12 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  dateLabelRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  searchWrap: { ...inputStyle, flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 0 },
  searchInput: { flex: 1, paddingVertical: 9, fontSize: 15, color: colors.text, outlineStyle: "none" } as any,
  pickerList: { maxHeight: 180, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md },
  patientRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 12, paddingVertical: 9 },
  patientRowHover: { backgroundColor: colors.surfaceMuted },
  patientRowActive: { backgroundColor: colors.primarySoft },
  patientRowText: { fontSize: 15, color: colors.text },
  patientRowTextActive: { color: colors.primaryDark, fontWeight: "600" },
  empty: { padding: 12, fontSize: 14, color: colors.textSecondary },
  error: { flex: 1, alignSelf: "center", fontSize: 13, color: colors.dangerText },
});
