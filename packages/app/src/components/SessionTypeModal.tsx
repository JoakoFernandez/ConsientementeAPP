import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet } from "react-native";
import { SessionType } from "@consientemente/core";
import { t } from "../i18n";
import { attempt } from "../utils/errors";
import { currencySymbol, parseAmount } from "../utils/formatters";
import { useSessionTypeStore } from "../stores/sessionTypeStore";
import { colors } from "../theme";
import { ModalCard } from "./ui/ModalCard";
import { Field } from "./ui/Field";
import { Button } from "./ui/Button";
import { Checkbox } from "./ui/Checkbox";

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
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setName(type?.name ?? "");
    setDuration(String(type?.duration ?? 50));
    setFee(String(type?.fee ?? 0));
    setIsOnline(type?.isOnline ?? false);
    setIsActive(type?.isActive ?? true);
    setError(null);
  }, [visible]);

  async function handleSave() {
    const minutes = parseInt(duration, 10);
    const feeValue = parseAmount(fee || "0");
    const problem = !name.trim()
      ? t("errors.nameRequired")
      : Number.isNaN(minutes) || minutes <= 0
        ? t("session.invalidDuration")
        : Number.isNaN(feeValue) || feeValue < 0
          ? t("patient.invalidAmount")
          : null;
    setError(problem);
    if (problem) return;
    const saved = await attempt(() => save({ id: type?.id, name, duration: minutes, fee: feeValue, isOnline, isActive }), t("feedback.saved"));
    if (saved !== undefined) onClose();
  }

  return (
    <ModalCard
      visible={visible}
      title={type ? t("sessionType.edit") : t("sessionType.new")}
      onClose={onClose}
      width={420}
      footer={
        <>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Button variant="secondary" label={t("common.cancel")} onPress={onClose} />
          <Button label={t("common.save")} onPress={handleSave} />
        </>
      }
    >
      <Field label={t("sessionType.name")} value={name} onChangeText={setName} />
      <View style={styles.row}>
        <Field containerStyle={styles.flex} label={t("sessionType.duration")} value={duration} onChangeText={(v) => setDuration(v.replace(/\D/g, ""))} keyboardType="numeric" />
        <Field
          containerStyle={styles.flex}
          label={`${t("sessionType.fee")} (${currencySymbol()})`}
          value={fee}
          onChangeText={(v) => setFee(v.replace(/[^\d.,]/g, ""))}
          keyboardType="numeric"
        />
      </View>
      <Text style={styles.hint}>{t("sessionType.feeHint")}</Text>
      <Checkbox label={t("sessionType.online")} value={isOnline} onChange={setIsOnline} />
      <Checkbox label={t("sessionType.active")} value={isActive} onChange={setIsActive} />
    </ModalCard>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 12 },
  flex: { flex: 1 },
  hint: { fontSize: 12, color: colors.textMuted, marginTop: -6 },
  error: { flex: 1, alignSelf: "center", fontSize: 13, color: colors.dangerText },
});
