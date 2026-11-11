import React, { useEffect, useState } from "react";
import { Modal, View, Text, TextInput, TouchableOpacity, ScrollView, StyleSheet, KeyboardAvoidingView, Platform } from "react-native";
import { CalendarExceptionKind, CancelReason, MAX_EXCEPTION_DAYS, eachDateKey, toDateKey } from "@consientemente/core";
import { t } from "../i18n";
import { showAlert } from "../utils/alert";
import { formatDate, formatTime, parseDateText, toDateText } from "../utils/date";
import { DayConflict, addDayOff, cancelConflicts, findConflicts } from "../utils/dayOff";
import { colors, radius, cardShadow } from "../theme";

export type TimeOffMode = "vacation" | "holiday";

interface TimeOffModalProps {
  visible: boolean;
  mode: TimeOffMode;
  initialDate: Date;
  onClose: () => void;
  /** Called after the exception is saved (and sessions were cancelled), to reload data. */
  onSaved: () => void;
}

// Vacation: blocked while there are active sessions (or uncreated regular slots) in the range; the
// professional must cancel them explicitly first. Holiday: the day's active sessions are cancelled
// together with the save (national-holiday rule).
export function TimeOffModal({ visible, mode, initialDate, onClose, onSaved }: TimeOffModalProps) {
  const [startText, setStartText] = useState(toDateText(initialDate));
  const [endText, setEndText] = useState(toDateText(initialDate));
  const [note, setNote] = useState("");
  const [conflicts, setConflicts] = useState<DayConflict[] | null>(null);
  const [busy, setBusy] = useState(false);
  const isVacation = mode === "vacation";

  useEffect(() => {
    if (visible) {
      setStartText(toDateText(initialDate));
      setEndText(toDateText(initialDate));
      setNote("");
      setConflicts(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  function readRange(): { startKey: string; endKey: string } | null {
    const start = isVacation ? parseDateText(startText) : initialDate;
    const end = isVacation ? parseDateText(endText) : initialDate;
    if (!start || !end || start > end) {
      showAlert(t("common.error"), t("dayOff.invalidRange"));
      return null;
    }
    const startKey = toDateKey(start);
    const endKey = toDateKey(end);
    if (eachDateKey(startKey, endKey).length > MAX_EXCEPTION_DAYS) {
      showAlert(t("common.error"), t("dayOff.tooLong", { days: MAX_EXCEPTION_DAYS }));
      return null;
    }
    return { startKey, endKey };
  }

  async function run(action: () => Promise<void>) {
    setBusy(true);
    try {
      await action();
    } catch (e: any) {
      showAlert(t("common.error"), e?.message || String(e));
    } finally {
      setBusy(false);
    }
  }

  const save = () =>
    run(async () => {
      const range = readRange();
      if (!range) return;
      const found = await findConflicts(range.startKey, range.endKey, isVacation);
      // Vacation: never save over active sessions; show them so they can be cancelled first.
      if (isVacation && found.length > 0) {
        setConflicts(found);
        return;
      }
      // Holiday: the first press shows what will be cancelled, the second one confirms.
      if (!isVacation && found.length > 0 && conflicts === null) {
        setConflicts(found);
        return;
      }
      const kind = isVacation ? CalendarExceptionKind.VACATION : CalendarExceptionKind.EXTRA_HOLIDAY;
      await addDayOff(kind, range.startKey, range.endKey, note, isVacation ? [] : found);
      onSaved();
      onClose();
    });

  const cancelForVacation = () =>
    run(async () => {
      if (!conflicts) return;
      await cancelConflicts(conflicts, CancelReason.VACATION);
      setConflicts([]);
      onSaved();
    });

  const pending = conflicts?.length ?? 0;
  const blocked = isVacation && pending > 0;
  const saveLabel = isVacation
    ? t(conflicts === null ? "dayOff.check" : "dayOff.saveVacation")
    : pending > 0
      ? t("dayOff.saveHolidayAndCancel", { count: pending })
      : t("dayOff.saveHoliday");

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.overlay}>
        <View style={styles.card}>
          <ScrollView>
            <Text style={styles.title}>{isVacation ? t("dayOff.vacationTitle") : t("dayOff.holidayTitle")}</Text>

            {isVacation ? (
              <View style={styles.row}>
                <View style={styles.rowItem}>
                  <Text style={styles.label}>{t("dayOff.from")} *</Text>
                  <TextInput
                    style={styles.input}
                    value={startText}
                    onChangeText={(v) => { setStartText(v.replace(/[^\d/]/g, "")); setConflicts(null); }}
                    placeholder="DD/MM/YYYY"
                    placeholderTextColor={colors.textMuted}
                  />
                </View>
                <View style={styles.rowItem}>
                  <Text style={styles.label}>{t("dayOff.to")} *</Text>
                  <TextInput
                    style={styles.input}
                    value={endText}
                    onChangeText={(v) => { setEndText(v.replace(/[^\d/]/g, "")); setConflicts(null); }}
                    placeholder="DD/MM/YYYY"
                    placeholderTextColor={colors.textMuted}
                  />
                </View>
              </View>
            ) : (
              <Text style={styles.dateLine}>{formatDate(initialDate)}</Text>
            )}

            <Text style={styles.label}>{isVacation ? t("dayOff.note") : t("dayOff.holidayName")}</Text>
            <TextInput
              style={styles.input}
              value={note}
              onChangeText={setNote}
              placeholder={isVacation ? t("dayOff.notePlaceholder") : t("dayOff.holidayNamePlaceholder")}
              placeholderTextColor={colors.textMuted}
            />

            {pending > 0 && (
              <View style={styles.conflictBox}>
                <Text style={styles.conflictTitle}>{t("dayOff.conflictsTitle", { count: pending })}</Text>
                <Text style={styles.conflictHelp}>
                  {isVacation ? t("dayOff.conflictsVacationHelp") : t("dayOff.conflictsHolidayHelp")}
                </Text>
                {conflicts!.map((c, i) => (
                  <Text key={i} style={styles.conflictItem}>
                    • {formatDate(c.date)} · {formatTime(c.date)} · {c.patientName}
                    {c.session ? "" : ` (${t("dayOff.regularSlot")})`}
                  </Text>
                ))}
                {isVacation && (
                  <TouchableOpacity style={styles.dangerBtn} onPress={cancelForVacation} disabled={busy}>
                    <Text style={styles.dangerText}>{t("dayOff.cancelForVacation", { count: pending })}</Text>
                  </TouchableOpacity>
                )}
              </View>
            )}

            <View style={styles.btnRow}>
              <TouchableOpacity style={[styles.btn, styles.cancelBtn]} onPress={onClose}>
                <Text style={styles.cancelText}>{t("common.cancel")}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.btn, styles.saveBtn, (busy || blocked) && styles.saveBtnDisabled]}
                onPress={save}
                disabled={busy || blocked}
              >
                <Text style={styles.saveText}>{saveLabel}</Text>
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
  dateLine: { fontSize: 15, fontWeight: "600", color: colors.text, marginBottom: 4 },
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
  row: { flexDirection: "row", gap: 10 },
  rowItem: { flex: 1 },
  conflictBox: {
    backgroundColor: colors.warningLight,
    borderRadius: radius.sm,
    padding: radius.md,
    marginTop: radius.md,
  },
  conflictTitle: { fontSize: 14, fontWeight: "700", color: colors.warningText },
  conflictHelp: { fontSize: 13, color: colors.textSecondary, marginTop: 4, marginBottom: 6 },
  conflictItem: { fontSize: 13, color: colors.text, marginTop: 2 },
  dangerBtn: {
    backgroundColor: colors.danger,
    borderRadius: radius.sm,
    paddingVertical: 10,
    alignItems: "center",
    marginTop: 10,
  },
  dangerText: { color: colors.white, fontWeight: "700", fontSize: 14 },
  btnRow: { flexDirection: "row", gap: 10, marginTop: 18 },
  btn: { flex: 1, paddingVertical: 12, borderRadius: radius.md, alignItems: "center" },
  cancelBtn: { backgroundColor: colors.surfaceMuted },
  cancelText: { color: colors.textSecondary, fontWeight: "600", fontSize: 15 },
  saveBtn: { backgroundColor: colors.primary, ...cardShadow },
  saveBtnDisabled: { opacity: 0.6 },
  saveText: { color: colors.white, fontWeight: "700", fontSize: 15 },
});
