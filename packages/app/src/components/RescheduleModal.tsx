import React, { useEffect, useState } from "react";
import { View, StyleSheet } from "react-native";
import { Session } from "@consientemente/core";
import { t } from "../i18n";
import { parseDateText, toDateText } from "../utils/date";
import { ModalCard } from "./ui/ModalCard";
import { Field } from "./ui/Field";
import { Button } from "./ui/Button";

const TIME_RE = /^([01]?\d|2[0-3]):([0-5]\d)$/;

interface RescheduleModalProps {
  session: Session | null;
  patientName: string;
  onClose: () => void;
  /** Resolves when the move is done (or the user backed out of a warning); the modal stays open meanwhile. */
  onSubmit: (session: Session, date: Date) => Promise<void> | void;
}

/** Date/time form to move a session; the keyboard/touch alternative to dragging in the week view. */
export function RescheduleModal({ session, patientName, onClose, onSubmit }: RescheduleModalProps) {
  const [dateText, setDateText] = useState("");
  const [timeText, setTimeText] = useState("");
  const [error, setError] = useState<{ date?: string; time?: string }>({});

  useEffect(() => {
    if (!session) return;
    const d = new Date(session.date);
    setDateText(toDateText(d));
    setTimeText(`${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`);
    setError({});
  }, [session]);

  async function submit() {
    if (!session) return;
    const date = parseDateText(dateText);
    const time = TIME_RE.exec(timeText.trim());
    setError({ date: date ? undefined : t("session.invalidDate"), time: time ? undefined : t("patient.invalidTime") });
    if (!date || !time) return;
    date.setHours(Number(time[1]), Number(time[2]), 0, 0);
    await onSubmit(session, date);
  }

  return (
    <ModalCard
      visible={session !== null}
      title={t("week.reschedule")}
      subtitle={patientName}
      onClose={onClose}
      width={400}
      footer={
        <>
          <Button variant="secondary" label={t("common.cancel")} onPress={onClose} />
          <Button label={t("week.reschedule")} onPress={submit} testID="reschedule-submit" />
        </>
      }
    >
      <View style={styles.row}>
        <Field
          containerStyle={styles.flex}
          label={t("session.date")}
          value={dateText}
          onChangeText={(v) => setDateText(v.replace(/[^\d/]/g, ""))}
          placeholder={t("common.datePlaceholder")}
          error={error.date}
          testID="reschedule-date"
        />
        <Field
          containerStyle={styles.flex}
          label={t("patient.time")}
          value={timeText}
          onChangeText={(v) => setTimeText(v.replace(/[^\d:]/g, ""))}
          placeholder={t("common.timePlaceholder")}
          error={error.time}
          testID="reschedule-time"
        />
      </View>
    </ModalCard>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 12 },
  flex: { flex: 1 },
});
