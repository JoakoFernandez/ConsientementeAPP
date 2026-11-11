import React, { useEffect, useState } from "react";
import { Modal, View, Text, TextInput, TouchableOpacity, StyleSheet } from "react-native";
import { Session } from "@consientemente/core";
import { t } from "../i18n";
import { showAlert } from "../utils/alert";
import { parseDateText, toDateText } from "../utils/date";
import { colors, radius, cardShadow } from "../theme";

const TIME_RE = /^([01]?\d|2[0-3]):([0-5]\d)$/;

interface RescheduleModalProps {
  session: Session | null;
  patientName: string;
  onClose: () => void;
  onSubmit: (session: Session, date: Date) => void;
}

/** Date/time form to move a session; the keyboard/touch alternative to dragging in the week view. */
export function RescheduleModal({ session, patientName, onClose, onSubmit }: RescheduleModalProps) {
  const [dateText, setDateText] = useState("");
  const [timeText, setTimeText] = useState("");

  useEffect(() => {
    if (!session) return;
    const d = new Date(session.date);
    setDateText(toDateText(d));
    setTimeText(`${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`);
  }, [session]);

  function submit() {
    if (!session) return;
    const date = parseDateText(dateText);
    const time = TIME_RE.exec(timeText.trim());
    if (!date) return showAlert(t("common.error"), t("session.invalidDate"));
    if (!time) return showAlert(t("common.error"), t("patient.invalidTime"));
    date.setHours(Number(time[1]), Number(time[2]), 0, 0);
    onSubmit(session, date);
  }

  return (
    <Modal visible={session !== null} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <Text style={styles.title}>{t("week.reschedule")}</Text>
          <Text style={styles.subtitle}>{patientName}</Text>
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>{t("session.date")}</Text>
              <TextInput style={styles.input} value={dateText} onChangeText={(v) => setDateText(v.replace(/[^\d/]/g, ""))} placeholder="DD/MM/YYYY" testID="reschedule-date" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>{t("patient.time")}</Text>
              <TextInput style={styles.input} value={timeText} onChangeText={(v) => setTimeText(v.replace(/[^\d:]/g, ""))} placeholder="HH:MM" testID="reschedule-time" />
            </View>
          </View>
          <View style={styles.btnRow}>
            <TouchableOpacity style={[styles.btn, styles.cancelBtn]} onPress={onClose}>
              <Text style={styles.cancelText}>{t("common.cancel")}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.btn, styles.saveBtn]} onPress={submit}>
              <Text style={styles.saveText}>{t("week.reschedule")}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: "rgba(62,54,46,0.45)", justifyContent: "center", padding: radius.lg },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: radius.lg, width: "100%", maxWidth: 420, alignSelf: "center", ...cardShadow },
  title: { fontSize: 18, fontWeight: "700", color: colors.text },
  subtitle: { fontSize: 14, color: colors.textSecondary, marginTop: 2 },
  row: { flexDirection: "row", gap: 10 },
  label: { fontSize: 13, fontWeight: "600", color: colors.textSecondary, marginTop: 10, marginBottom: 4 },
  input: {
    backgroundColor: colors.surfaceSoft, borderRadius: radius.sm, paddingHorizontal: 12, paddingVertical: 10,
    fontSize: 15, borderWidth: 1, borderColor: colors.border, color: colors.text,
  },
  btnRow: { flexDirection: "row", gap: 10, marginTop: 18 },
  btn: { flex: 1, paddingVertical: 12, borderRadius: radius.md, alignItems: "center" },
  cancelBtn: { backgroundColor: colors.surfaceMuted },
  cancelText: { color: colors.textSecondary, fontWeight: "600" },
  saveBtn: { backgroundColor: colors.primary },
  saveText: { color: colors.white, fontWeight: "700" },
});
