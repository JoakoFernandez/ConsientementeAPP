import React, { useState } from "react";
import { View, Text, ScrollView, StyleSheet, useWindowDimensions } from "react-native";
import {
  Patient,
  PaymentFrequency,
  PatientAgeCategory,
  WeekDay,
  RegularSchedule,
  BankAccount,
  ageOn,
  ageCategoryFor,
  toWhatsAppNumber,
  fromDateKey,
  toDateKey,
} from "@consientemente/core";
import { t } from "../i18n";
import { currencySymbol, getWeekDayLabel, parseAmount } from "../utils/formatters";
import { parseDateText, toDateText } from "../utils/date";
import { colors, radius, type } from "../theme";
import { Field, FieldLabel } from "./ui/Field";
import { Button } from "./ui/Button";
import { Segmented } from "./ui/Segmented";

export interface PatientFormData {
  dni: string;
  name: string;
  phone: string;
  bankAccounts: BankAccount[];
  ageCategory: PatientAgeCategory;
  age: number;
  birthDate: string | null;
  parentsNames: string;
  regularSchedules: RegularSchedule[];
  paymentFrequency: PaymentFrequency;
  paymentAmount: number;
  notes: string;
}

interface PatientFormProps {
  initial?: Patient | null;
  onSubmit: (data: PatientFormData) => Promise<void>;
  onCancel: () => void;
}

const TIME_RE = /^([01]?\d|2[0-3]):([0-5]\d)$/;

// Mount with a `key` per patient: the fields are read from `initial` only once.
export function PatientForm({ initial, onSubmit, onCancel }: PatientFormProps) {
  const { width } = useWindowDimensions();
  const twoColumns = width >= 760;
  const [dni, setDni] = useState(initial?.dni ?? "");
  const [name, setName] = useState(initial?.name ?? "");
  const [phone, setPhone] = useState(initial?.phone ?? "");
  const [banks, setBanks] = useState<BankAccount[]>(initial?.bankAccounts?.length ? initial.bankAccounts : []);
  const [ageCategory, setAgeCategory] = useState<PatientAgeCategory>(initial?.ageCategory ?? PatientAgeCategory.ADULT);
  const [age, setAge] = useState(initial ? String(initial.age) : "");
  const [birthText, setBirthText] = useState(initial?.birthDate && fromDateKey(initial.birthDate) ? toDateText(fromDateKey(initial.birthDate)!) : "");
  // With a valid birth date, age and minor/adult are derived and locked.
  const birthDay = parseDateText(birthText);
  const autoAge = birthDay ? ageOn(toDateKey(birthDay), new Date()) : null;
  const effectiveAge = autoAge !== null ? String(autoAge) : age;
  const effectiveCategory = autoAge !== null ? ageCategoryFor(autoAge) : ageCategory;
  const [parentsNames, setParentsNames] = useState(initial?.parentsNames ?? "");
  const [schedules, setSchedules] = useState<RegularSchedule[]>(initial?.regularSchedules?.length ? initial.regularSchedules : []);
  const [paymentFrequency, setPaymentFrequency] = useState<PaymentFrequency>(initial?.paymentFrequency ?? PaymentFrequency.PER_SESSION);
  const [paymentAmount, setPaymentAmount] = useState(initial ? String(initial.paymentAmount) : "");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [error, setError] = useState<string | null>(null);

  const updateSchedule = (index: number, patch: Partial<RegularSchedule>) => setSchedules((prev) => prev.map((s, i) => (i === index ? { ...s, ...patch } : s)));
  const updateBank = (index: number, patch: Partial<BankAccount>) => setBanks((prev) => prev.map((b, i) => (i === index ? { ...b, ...patch } : b)));

  function validate(): string | null {
    const dniValue = dni.trim();
    if (!dniValue || !name.trim()) return t("patient.requiredFields");
    if (!/^\d+$/.test(dniValue)) return t("patient.invalidDni");
    if (phone.trim() !== "" && !toWhatsAppNumber(phone)) return t("patient.invalidPhone");
    if (birthText.trim() !== "" && autoAge === null) return t("patient.invalidBirthDate");
    const ageNum = parseInt(effectiveAge, 10);
    if (!effectiveAge || Number.isNaN(ageNum) || ageNum < 0 || ageNum > 120) return t("patient.invalidAge");
    const amountNum = parseAmount(paymentAmount);
    if (paymentAmount !== "" && (Number.isNaN(amountNum) || amountNum < 0)) return t("patient.invalidAmount");
    // A schedule without a valid time used to be dropped silently on save; say so instead.
    for (const s of schedules) if (!TIME_RE.test(s.time.trim())) return t("patient.scheduleNeedsTime");
    const keys = schedules.map((s) => `${s.weekDay}|${s.time.trim()}`);
    if (new Set(keys).size !== keys.length) return t("patient.duplicateSchedule");
    for (const b of banks) if (b.accountNumber.trim() !== "" && !/^\d+$/.test(b.accountNumber.trim())) return t("patient.invalidAccountNumber");
    return null;
  }

  async function handleSave() {
    const problem = validate();
    setError(problem);
    if (problem) return;
    await onSubmit({
      dni: dni.trim(),
      name: name.trim(),
      phone: phone.trim(),
      bankAccounts: banks.filter((b) => b.bankName.trim() !== "" || b.alias.trim() !== "" || b.accountNumber.trim() !== ""),
      ageCategory: effectiveCategory,
      age: parseInt(effectiveAge, 10),
      birthDate: birthDay && autoAge !== null ? toDateKey(birthDay) : null,
      parentsNames,
      regularSchedules: schedules.map((s) => ({ ...s, time: s.time.trim() })),
      paymentFrequency,
      paymentAmount: parseAmount(paymentAmount) || 0,
      notes,
    });
  }

  const pair = (a: React.ReactNode, b: React.ReactNode) => (
    <View style={twoColumns ? styles.pair : styles.stack}>
      <View style={styles.flex}>{a}</View>
      <View style={styles.flex}>{b}</View>
    </View>
  );

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <Section title={t("patient.sectionPersonal")}>
          {pair(
            <Field label={`${t("patient.name")} *`} value={name} onChangeText={setName} placeholder={t("patient.namePlaceholder")} testID="patient-name" />,
            <Field label={`${t("patient.dni")} *`} value={dni} onChangeText={(v) => setDni(v.replace(/[^\d]/g, ""))} keyboardType="numeric" placeholder="1234567" testID="patient-dni" />
          )}
          {pair(
            <Field label={t("patient.birthDate")} value={birthText} onChangeText={(v) => setBirthText(v.replace(/[^\d/]/g, ""))} placeholder={t("common.datePlaceholder")} hint={t("patient.birthDateHint")} />,
            <Field
              label={`${t("patient.age")} *`}
              value={effectiveAge}
              onChangeText={(v) => setAge(v.replace(/[^\d]/g, ""))}
              editable={autoAge === null}
              keyboardType="numeric"
              hint={autoAge !== null ? t("patient.ageAuto") : undefined}
              style={autoAge !== null ? styles.locked : undefined}
            />
          )}
          <View style={styles.group}>
            <FieldLabel>{t("patient.ageCategory")}</FieldLabel>
            <Segmented
              value={effectiveCategory}
              onChange={(v) => autoAge === null && setAgeCategory(v)}
              options={[
                { value: PatientAgeCategory.ADULT, label: t("patient.adult") },
                { value: PatientAgeCategory.MINOR, label: t("patient.minor") },
              ]}
            />
          </View>
          {effectiveCategory === PatientAgeCategory.MINOR && (
            <Field label={t("patient.parentsNames")} value={parentsNames} onChangeText={setParentsNames} placeholder={t("patient.parentsPlaceholder")} />
          )}
        </Section>

        <Section title={t("patient.sectionContactPayment")}>
          <Field
            label={t("patient.phone")}
            value={phone}
            onChangeText={(v) => setPhone(v.replace(/[^\d+\s-]/g, ""))}
            keyboardType="phone-pad"
            placeholder="0981 123 456"
            hint={t("patient.phoneHint")}
          />
          <View style={styles.group}>
            <FieldLabel>{t("patient.paymentFrequency")}</FieldLabel>
            <Segmented
              value={paymentFrequency}
              onChange={setPaymentFrequency}
              options={[
                { value: PaymentFrequency.PER_SESSION, label: t("patient.perSession") },
                { value: PaymentFrequency.WEEKLY, label: t("patient.weekly") },
                { value: PaymentFrequency.MONTHLY, label: t("patient.monthly") },
              ]}
            />
          </View>
          <Field
            label={`${t("patient.paymentAmount")} (${currencySymbol()})`}
            value={paymentAmount}
            onChangeText={(v) => setPaymentAmount(v.replace(/[^\d.,]/g, ""))}
            keyboardType="numeric"
            placeholder="0"
            containerStyle={twoColumns ? styles.half : undefined}
          />
        </Section>

        <Section title={t("patient.regularSchedule")} hint={schedules.length === 0 ? t("patient.noSchedule") : undefined}>
          {schedules.map((s, idx) => (
            <View key={idx} style={styles.scheduleRow}>
              <Segmented
                value={s.weekDay}
                onChange={(w) => updateSchedule(idx, { weekDay: w })}
                options={Object.values(WeekDay).map((w) => ({ value: w, label: getWeekDayLabel(w).slice(0, 3) }))}
              />
              <Field
                label={t("patient.time")}
                value={s.time}
                onChangeText={(v) => updateSchedule(idx, { time: v.replace(/[^\d:]/g, "") })}
                placeholder="09:00"
                containerStyle={styles.timeField}
              />
              <Button size="sm" variant="ghost" icon="x" label={t("common.remove")} onPress={() => setSchedules((prev) => prev.filter((_, i) => i !== idx))} />
            </View>
          ))}
          <Button size="sm" variant="ghost" icon="plus" label={t("patient.addSchedule")} onPress={() => setSchedules((prev) => [...prev, { weekDay: WeekDay.MONDAY, time: "" }])} style={styles.addBtn} />
        </Section>

        <Section title={t("patient.bankAccount")} hint={banks.length === 0 ? t("patient.noBankAccounts") : undefined}>
          {banks.map((b, idx) => (
            <View key={idx} style={styles.bankBox}>
              <View style={styles.bankHeader}>
                <Text style={styles.bankTitle}>{t("patient.bankAccount")} {idx + 1}</Text>
                <Button size="sm" variant="ghost" icon="x" label={t("common.remove")} onPress={() => setBanks((prev) => prev.filter((_, i) => i !== idx))} />
              </View>
              {pair(
                <Field label={t("patient.bankName")} value={b.bankName} onChangeText={(v) => updateBank(idx, { bankName: v })} placeholder={t("patient.bankNamePlaceholder")} />,
                <Field label={t("patient.bankAlias")} value={b.alias} onChangeText={(v) => updateBank(idx, { alias: v })} placeholder={t("patient.bankAliasPlaceholder")} />
              )}
              <Field
                label={t("patient.accountNumber")}
                value={b.accountNumber}
                onChangeText={(v) => updateBank(idx, { accountNumber: v.replace(/[^\d]/g, "") })}
                keyboardType="numeric"
                placeholder="0000000000"
              />
            </View>
          ))}
          <Button size="sm" variant="ghost" icon="plus" label={t("patient.addBankAccount")} onPress={() => setBanks((prev) => [...prev, { bankName: "", alias: "", accountNumber: "" }])} style={styles.addBtn} />
        </Section>

        <Section title={t("patient.notes")}>
          <Field label={t("patient.notes")} value={notes} onChangeText={setNotes} multiline numberOfLines={3} />
        </Section>
      </ScrollView>

      <View style={styles.footer}>
        <View style={styles.footerInner}>
          {error ? <Text style={styles.error}>{error}</Text> : <View style={styles.flex} />}
          <Button variant="secondary" label={t("common.cancel")} onPress={onCancel} />
          <Button label={t("common.save")} onPress={handleSave} testID="patient-save" />
        </View>
      </View>
    </View>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {hint ? <Text style={styles.sectionHint}>{hint}</Text> : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: 24, paddingBottom: 40, gap: 28, maxWidth: 760, width: "100%", alignSelf: "center" },
  flex: { flex: 1 },
  pair: { flexDirection: "row", gap: 16 },
  stack: { gap: 12 },
  half: { maxWidth: "50%" },
  group: { gap: 6 },
  section: { gap: 12 },
  sectionTitle: { ...type.heading, color: colors.text, paddingBottom: 6, borderBottomWidth: 1, borderBottomColor: colors.border },
  sectionHint: { fontSize: 13, color: colors.textMuted },
  locked: { backgroundColor: colors.surfaceMuted, color: colors.textSecondary },
  scheduleRow: { flexDirection: "row", alignItems: "flex-end", gap: 10, flexWrap: "wrap" },
  timeField: { width: 96 },
  addBtn: { alignSelf: "flex-start", marginLeft: -10 },
  bankBox: { gap: 10, padding: 14, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  bankHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  bankTitle: { fontSize: 14, fontWeight: "500", color: colors.text },
  footer: { borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.surfaceSoft },
  footerInner: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 24, paddingVertical: 12, maxWidth: 760, width: "100%", alignSelf: "center" },
  error: { flex: 1, fontSize: 13, color: colors.dangerText },
});
