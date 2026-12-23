import React, { useEffect, useState } from "react";
import { View, Text, TextInput, Pressable, ScrollView, StyleSheet } from "react-native";
import { Patient, PaymentFrequency, PaymentStatus, InvoiceStatus, PaymentMethod } from "@consientemente/core";
import { t } from "../i18n";
import { currencySymbol, getPaymentMethodLabel, parseAmount } from "../utils/formatters";
import { colors, radius } from "../theme";
import { ModalCard } from "./ui/ModalCard";
import { Field, FieldLabel, inputStyle } from "./ui/Field";
import { Button } from "./ui/Button";
import { Segmented } from "./ui/Segmented";
import { Icon } from "./ui/Icon";
import { PAYMENT_METHODS } from "./PaymentMethodModal";

export interface NewPaymentInput {
  patientId: string;
  amount: number;
  frequency: PaymentFrequency;
  status: PaymentStatus;
  /** Only for a payment already received. */
  method?: PaymentMethod;
  invoiceStatus: InvoiceStatus;
}

interface NewPaymentModalProps {
  visible: boolean;
  patients: Patient[];
  onClose: () => void;
  /** Return false to keep the form open. */
  onSave: (input: NewPaymentInput) => Promise<boolean>;
}

export function NewPaymentModal({ visible, patients, onClose, onSave }: NewPaymentModalProps) {
  const [patientId, setPatientId] = useState("");
  const [query, setQuery] = useState("");
  const [amount, setAmount] = useState("");
  const [frequency, setFrequency] = useState(PaymentFrequency.PER_SESSION);
  const [status, setStatus] = useState(PaymentStatus.PAID);
  const [method, setMethod] = useState(PaymentMethod.CASH);
  const [invoice, setInvoice] = useState(InvoiceStatus.PENDING);
  const [error, setError] = useState<string | null>(null);
  const matches = patients.filter((p) => p.isActive && p.name.toLowerCase().includes(query.trim().toLowerCase()));

  useEffect(() => {
    if (!visible) return;
    setPatientId("");
    setQuery("");
    setAmount("");
    setFrequency(PaymentFrequency.PER_SESSION);
    setStatus(PaymentStatus.PAID);
    setMethod(PaymentMethod.CASH);
    setInvoice(InvoiceStatus.PENDING);
    setError(null);
  }, [visible]);

  // Picking a patient suggests their usual fee and payment frequency.
  function choosePatient(p: Patient) {
    setPatientId(p.id);
    setFrequency(p.paymentFrequency);
    if (!amount && p.paymentAmount > 0) setAmount(String(p.paymentAmount));
  }

  async function save() {
    const value = parseAmount(amount);
    const problem = !patientId ? t("session.needPatient") : Number.isNaN(value) || value <= 0 ? t("patient.invalidAmount") : null;
    setError(problem);
    if (problem) return;
    const ok = await onSave({
      patientId,
      amount: value,
      frequency,
      status,
      method: status === PaymentStatus.PAID ? method : undefined,
      invoiceStatus: invoice,
    });
    if (ok) onClose();
  }

  return (
    <ModalCard
      visible={visible}
      title={t("payment.new")}
      onClose={onClose}
      footer={
        <>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Button variant="secondary" label={t("common.cancel")} onPress={onClose} />
          <Button label={status === PaymentStatus.PAID ? t("payment.registerPaid") : t("payment.registerPending")} onPress={save} testID="payment-save" />
        </>
      }
    >
      <View style={styles.group}>
        <FieldLabel>{t("session.selectPatient")}</FieldLabel>
        <View style={styles.searchWrap}>
          <Icon name="search" size={15} color={colors.textMuted} />
          <TextInput style={styles.searchInput} value={query} onChangeText={setQuery} placeholder={t("common.search")} placeholderTextColor={colors.textMuted} />
        </View>
        <ScrollView style={styles.picker} nestedScrollEnabled>
          {matches.map((p) => {
            const active = p.id === patientId;
            return (
              <Pressable
                key={p.id}
                onPress={() => choosePatient(p)}
                accessibilityRole="radio"
                accessibilityState={{ checked: active }}
                style={({ hovered }: any) => [styles.option, hovered && styles.optionHover, active && styles.optionActive]}
              >
                <Text style={[styles.optionText, active && styles.optionTextActive]}>{p.name}</Text>
                {active && <Icon name="check" size={16} color={colors.primaryDark} />}
              </Pressable>
            );
          })}
          {matches.length === 0 && <Text style={styles.empty}>{t("patient.noResults")}</Text>}
        </ScrollView>
      </View>

      <Field label={`${t("payment.amount")} (${currencySymbol()})`} value={amount} onChangeText={(v) => setAmount(v.replace(/[^\d.,]/g, ""))} keyboardType="numeric" placeholder="0" />

      <View style={styles.group}>
        <FieldLabel>{t("payment.status")}</FieldLabel>
        <Segmented
          value={status}
          onChange={setStatus}
          options={[
            { value: PaymentStatus.PAID, label: t("payment.paidNow") },
            { value: PaymentStatus.PENDING, label: t("payment.pending") },
          ]}
        />
      </View>

      {status === PaymentStatus.PAID && (
        <View style={styles.group}>
          <FieldLabel>{t("payment.method")}</FieldLabel>
          <Segmented value={method} onChange={setMethod} options={PAYMENT_METHODS.map((m) => ({ value: m, label: getPaymentMethodLabel(m) }))} />
        </View>
      )}

      <View style={styles.row}>
        <View style={styles.group}>
          <FieldLabel>{t("patient.paymentFrequency")}</FieldLabel>
          <Segmented
            value={frequency}
            onChange={setFrequency}
            options={[
              { value: PaymentFrequency.PER_SESSION, label: t("patient.perSession") },
              { value: PaymentFrequency.WEEKLY, label: t("patient.weekly") },
              { value: PaymentFrequency.MONTHLY, label: t("patient.monthly") },
            ]}
          />
        </View>
        <View style={styles.group}>
          <FieldLabel>{t("payment.invoiceStatus")}</FieldLabel>
          <Segmented
            value={invoice}
            onChange={setInvoice}
            options={[
              { value: InvoiceStatus.PENDING, label: t("payment.invoicePending") },
              { value: InvoiceStatus.ISSUED, label: t("payment.invoiceIssued") },
            ]}
          />
        </View>
      </View>
    </ModalCard>
  );
}

const styles = StyleSheet.create({
  group: { gap: 6 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 16 },
  searchWrap: { ...inputStyle, flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 0 },
  searchInput: { flex: 1, paddingVertical: 9, fontSize: 15, color: colors.text, outlineStyle: "none" } as any,
  picker: { maxHeight: 160, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md },
  option: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 12, paddingVertical: 9 },
  optionHover: { backgroundColor: colors.surfaceMuted },
  optionActive: { backgroundColor: colors.primarySoft },
  optionText: { fontSize: 15, color: colors.text },
  optionTextActive: { color: colors.primaryDark, fontWeight: "600" },
  empty: { padding: 12, fontSize: 14, color: colors.textSecondary },
  error: { flex: 1, alignSelf: "center", fontSize: 13, color: colors.dangerText },
});
