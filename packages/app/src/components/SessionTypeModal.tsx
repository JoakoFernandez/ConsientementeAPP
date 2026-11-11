import React, { useEffect, useState } from "react";
import { Modal, View, Text, TextInput, TouchableOpacity, StyleSheet } from "react-native";
import { SessionType } from "@consientemente/core";
import { t } from "../i18n";
import { showAlert } from "../utils/alert";
import { currencySymbol, parseAmount } from "../utils/formatters";
import { useSessionTypeStore } from "../stores/sessionTypeStore";
import { colors, radius, cardShadow } from "../theme";

interface SessionTypeModalProps {
  visible: boolean;
  /** Type to edit, or null for a new one. */
  type: SessionType | null;
  onClose: () => void;
}

export function SessionTypeModal({ visible, type, onClose }: SessionTypeModalProps) {
  const save = useSessionTypeStore((s) => s.save);
  const [name, setName] = useState("");
  const [duration, setDuration] = useState("50");
  const [fee, setFee] = useState("0");
  const [isOnline, setIsOnline] = useState(false);
  const [isActive, setIsActive] = useState(true);

  useEffect(() => {
    if (!visible) return;
    setName(type?.name ?? "");
    setDuration(String(type?.duration ?? 50));
    setFee(String(type?.fee ?? 0));
    setIsOnline(type?.isOnline ?? false);
    setIsActive(type?.isActive ?? true);
  }, [visible]);

  async function handleSave() {
    const feeValue = parseAmount(fee || "0");
    try {
      await save({ id: type?.id, name, duration: parseInt(duration, 10), fee: feeValue, isOnline, isActive });
      onClose();
    } catch (e: any) {
      showAlert(t("common.error"), e?.message || String(e));
    }
  }

  const toggle = (label: string, value: boolean, set: (v: boolean) => void) => (
    <TouchableOpacity style={styles.toggleRow} onPress={() => set(!value)}>
      <View style={[styles.box, value && styles.boxOn]}>{value && <Text style={styles.check}>✓</Text>}</View>
      <Text style={styles.toggleText}>{label}</Text>
    </TouchableOpacity>
  );

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <Text style={styles.title}>{type ? t("sessionType.edit") : t("sessionType.new")}</Text>
          <Text style={styles.label}>{t("sessionType.name")}</Text>
          <TextInput style={styles.input} value={name} onChangeText={setName} placeholderTextColor={colors.textMuted} />
          <Text style={styles.label}>{t("sessionType.duration")}</Text>
          <TextInput style={styles.input} value={duration} onChangeText={(v) => setDuration(v.replace(/\D/g, ""))} keyboardType="numeric" />
          <Text style={styles.label}>
            {t("sessionType.fee")} ({currencySymbol()})
          </Text>
          <TextInput style={styles.input} value={fee} onChangeText={(v) => setFee(v.replace(/[^\d.,]/g, ""))} keyboardType="numeric" />
          <Text style={styles.hint}>{t("sessionType.feeHint")}</Text>
          {toggle(t("sessionType.online"), isOnline, setIsOnline)}
          {toggle(t("sessionType.active"), isActive, setIsActive)}
          <View style={styles.btnRow}>
            <TouchableOpacity style={[styles.btn, styles.cancelBtn]} onPress={onClose}>
              <Text style={styles.cancelText}>{t("common.cancel")}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.btn, styles.saveBtn]} onPress={handleSave}>
              <Text style={styles.saveText}>{t("common.save")}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: "rgba(62,54,46,0.45)", justifyContent: "center", padding: radius.lg },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: radius.lg, width: "100%", maxWidth: 440, alignSelf: "center", ...cardShadow },
  title: { fontSize: 18, fontWeight: "700", color: colors.text, marginBottom: 6 },
  label: { fontSize: 13, fontWeight: "600", color: colors.textSecondary, marginTop: 10, marginBottom: 4 },
  hint: { fontSize: 12, color: colors.textMuted, marginTop: 4 },
  input: {
    backgroundColor: colors.surfaceSoft, borderRadius: radius.sm, paddingHorizontal: 12, paddingVertical: 10,
    fontSize: 15, borderWidth: 1, borderColor: colors.border, color: colors.text,
  },
  toggleRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 12 },
  box: { width: 22, height: 22, borderRadius: 4, borderWidth: 2, borderColor: colors.primary, alignItems: "center", justifyContent: "center" },
  boxOn: { backgroundColor: colors.primary },
  check: { color: colors.white, fontWeight: "800", fontSize: 14, lineHeight: 16 },
  toggleText: { fontSize: 14, color: colors.text },
  btnRow: { flexDirection: "row", gap: 10, marginTop: 18 },
  btn: { flex: 1, paddingVertical: 12, borderRadius: radius.md, alignItems: "center" },
  cancelBtn: { backgroundColor: colors.surfaceMuted },
  cancelText: { color: colors.textSecondary, fontWeight: "600" },
  saveBtn: { backgroundColor: colors.primary },
  saveText: { color: colors.white, fontWeight: "700" },
});
