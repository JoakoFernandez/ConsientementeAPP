import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet } from "react-native";
import { CalendarExceptionKind, MAX_EXCEPTION_DAYS, eachDateKey, toDateKey } from "@consientemente/core";
import { t } from "../i18n";
import { formatDate, formatTime, parseDateText, toDateText } from "../utils/date";
import { DayConflict, addDayOff, findConflicts } from "../utils/dayOff";
import { errorMessage } from "../utils/errors";
import { toast } from "./ui/Toast";
import { colors, radius } from "../theme";
import { ModalCard } from "./ui/ModalCard";
import { Field } from "./ui/Field";
import { Button } from "./ui/Button";

export type TimeOffMode = "vacation" | "holiday";

interface TimeOffModalProps {
  visible: boolean;
  mode: TimeOffMode;
  initialDate: Date;
  onClose: () => void;
  /** Called after the exception is saved (and sessions were cancelled), to reload data. */
  onSaved: () => void;
}

// Never saved over active sessions silently: the first press lists the sessions (and regular slots
// not created yet) in the range; the professional then confirms with a button that names how many
// will be cancelled. Cancelling and saving happen in the same step, so no session is left
// "cancelled for vacation" without a vacation.
export function TimeOffModal({ visible, mode, initialDate, onClose, onSaved }: TimeOffModalProps) {
  const [startText, setStartText] = useState(toDateText(initialDate));
  const [endText, setEndText] = useState(toDateText(initialDate));
  const [note, setNote] = useState("");
  const [conflicts, setConflicts] = useState<DayConflict[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const isVacation = mode === "vacation";

  useEffect(() => {
    if (visible) {
      setStartText(toDateText(initialDate));
      setEndText(toDateText(initialDate));
      setNote("");
      setConflicts(null);
      setError(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  function readRange(): { startKey: string; endKey: string } | null {
    const start = isVacation ? parseDateText(startText) : initialDate;
    const end = isVacation ? parseDateText(endText) : initialDate;
    if (!start || !end || start > end) {
      setError(t("dayOff.invalidRange"));
      return null;
    }
    const startKey = toDateKey(start);
    const endKey = toDateKey(end);
    if (eachDateKey(startKey, endKey).length > MAX_EXCEPTION_DAYS) {
      setError(t("dayOff.tooLong", { days: MAX_EXCEPTION_DAYS }));
      return null;
    }
    setError(null);
    return { startKey, endKey };
  }

  async function save() {
    const range = readRange();
    if (!range) return;
    try {
      const found = conflicts ?? (await findConflicts(range.startKey, range.endKey, isVacation));
      // First press: show what would be cancelled, the second press (button names the count) confirms.
      if (found.length > 0 && conflicts === null) {
        setConflicts(found);
        return;
      }
      const kind = isVacation ? CalendarExceptionKind.VACATION : CalendarExceptionKind.EXTRA_HOLIDAY;
      await addDayOff(kind, range.startKey, range.endKey, note, found);
      toast(isVacation ? t("feedback.vacationSaved") : t("feedback.holidaySaved"));
      onSaved();
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  const pending = conflicts?.length ?? 0;
  const saveLabel =
    pending > 0
      ? t(isVacation ? "dayOff.saveVacationAndCancel" : "dayOff.saveHolidayAndCancel", { count: pending })
      : isVacation
        ? t("dayOff.saveVacation")
        : t("dayOff.saveHoliday");

  return (
    <ModalCard
      visible={visible}
      title={isVacation ? t("dayOff.vacationTitle") : t("dayOff.holidayTitle")}
      subtitle={isVacation ? undefined : formatDate(initialDate)}
      onClose={onClose}
      footer={
        <>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Button variant="secondary" label={t("common.cancel")} onPress={onClose} />
          <Button variant={pending > 0 ? "danger" : "primary"} label={saveLabel} onPress={save} testID="timeoff-save" />
        </>
      }
    >
      {isVacation && (
        <View style={styles.row}>
          <Field
            containerStyle={styles.flex}
            label={t("dayOff.from")}
            value={startText}
            onChangeText={(v) => {
              setStartText(v.replace(/[^\d/]/g, ""));
              setConflicts(null);
            }}
            placeholder={t("common.datePlaceholder")}
          />
          <Field
            containerStyle={styles.flex}
            label={t("dayOff.to")}
            value={endText}
            onChangeText={(v) => {
              setEndText(v.replace(/[^\d/]/g, ""));
              setConflicts(null);
            }}
            placeholder={t("common.datePlaceholder")}
          />
        </View>
      )}

      <Field
        label={isVacation ? t("dayOff.note") : t("dayOff.holidayName")}
        value={note}
        onChangeText={setNote}
        placeholder={isVacation ? t("dayOff.notePlaceholder") : t("dayOff.holidayNamePlaceholder")}
      />

      {pending > 0 && (
        <View style={styles.conflictBox}>
          <Text style={styles.conflictTitle}>{t("dayOff.conflictsTitle", { count: pending })}</Text>
          <Text style={styles.conflictHelp}>{isVacation ? t("dayOff.conflictsVacationConfirm") : t("dayOff.conflictsHolidayHelp")}</Text>
          {conflicts!.map((c, i) => (
            <Text key={i} style={styles.conflictItem}>
              {formatDate(c.date)} · {formatTime(c.date)} · {c.patientName}
              {c.session ? "" : ` (${t("dayOff.regularSlot")})`}
            </Text>
          ))}
        </View>
      )}
    </ModalCard>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 12 },
  flex: { flex: 1 },
  conflictBox: { backgroundColor: colors.warningLight, borderRadius: radius.md, padding: 12, gap: 4 },
  conflictTitle: { fontSize: 14, fontWeight: "600", color: colors.warningText },
  conflictHelp: { fontSize: 13, color: colors.warningText, marginBottom: 4 },
  conflictItem: { fontSize: 13, color: colors.text },
  error: { flex: 1, alignSelf: "center", fontSize: 13, color: colors.dangerText },
});
