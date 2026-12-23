import React, { useEffect, useRef, useState } from "react";
import { View, Text, StyleSheet, ScrollView, TextInput } from "react-native";
import { SessionType, CalendarException, renderReminderTemplate } from "@consientemente/core";
import { useSettingsStore, Appearance, AUTO_LOCK_OPTIONS } from "../../src/stores/settingsStore";
import { useClinicStore } from "../../src/stores/clinicStore";
import { useCalendarExceptionStore } from "../../src/stores/calendarExceptionStore";
import { useSessionTypeStore } from "../../src/stores/sessionTypeStore";
import { removeDayOff } from "../../src/utils/dayOff";
import { askConfirm } from "../../src/utils/alert";
import { attempt, errorMessage } from "../../src/utils/errors";
import { exportEncryptedBackup, isBackupSupported, openEncryptedBackup, pickBackupFile } from "../../src/utils/backup";
import { changePassword, escrowAvailable, flush, lockNow, regenerateRecoveryCode, vaultExists } from "../../src/adapters/localStorage/vault";
import { SessionTypeModal } from "../../src/components/SessionTypeModal";
import { AutoBackupSection } from "../../src/components/AutoBackupSection";
import { formatCurrency } from "../../src/utils/formatters";
import { formatDate, formatTime, fromDateKey } from "../../src/utils/date";
import { setLanguage, t, Language, useLanguage } from "../../src/i18n";
import { getDesktop } from "../../src/utils/desktop";
import { colors, radius, type } from "../../src/theme";
import { Button } from "../../src/components/ui/Button";
import { Segmented } from "../../src/components/ui/Segmented";
import { Field, FieldLabel, inputStyle } from "../../src/components/ui/Field";
import { toast } from "../../src/components/ui/Toast";

type Group = "practice" | "agenda" | "security" | "preferences";

const stamp = (iso: string) => `${formatDate(new Date(iso))}, ${formatTime(new Date(iso))}`;

export default function Settings() {
  const { currency, setCurrency, showBirthdays, setShowBirthdays, lastBackupAt, setLastBackupAt, autoLockMinutes, setAutoLockMinutes, appearance, setAppearance } =
    useSettingsStore();
  const { profile, save, updateSettings } = useClinicStore();
  const { types: sessionTypes, load: loadSessionTypes } = useSessionTypeStore();
  const { exceptions, load: loadExceptions } = useCalendarExceptionStore();
  const lang = useLanguage((s) => s.language);
  const [group, setGroup] = useState<Group>("practice");

  const [clinicName, setClinicName] = useState("");
  const [psychologistName, setPsychologistName] = useState("");
  const [ruc, setRuc] = useState("");
  const [address, setAddress] = useState("");
  const [clinicPhone, setClinicPhone] = useState("");
  const [noShowText, setNoShowText] = useState("0");
  const [defaultLink, setDefaultLink] = useState("");
  const [template, setTemplate] = useState(t("reminder.message"));
  const [editingType, setEditingType] = useState<{ type: SessionType | null } | null>(null);

  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [newPw2, setNewPw2] = useState("");
  const [shownRecoveryCode, setShownRecoveryCode] = useState<string | null>(null);
  const [backupPassword, setBackupPassword] = useState("");
  const [backupPassword2, setBackupPassword2] = useState("");
  const vaultActive = vaultExists();
  const backupSupported = isBackupSupported();

  useEffect(() => {
    loadExceptions();
    loadSessionTypes();
  }, []);

  // Fill the forms once, when the profile is first available. Saving one section must not reset
  // what is being typed in another (each save sets a new `profile`).
  const filled = useRef(false);
  useEffect(() => {
    if (!profile || filled.current) return;
    filled.current = true;
    setClinicName(profile.clinicName);
    setPsychologistName(profile.psychologistName);
    setRuc(profile.ruc);
    setAddress(profile.address);
    setClinicPhone(profile.phone);
    setNoShowText(String(profile.noShowFeePercent));
    setDefaultLink(profile.defaultVideoLink);
    setTemplate(profile.reminderTemplate || t("reminder.message"));
  }, [profile]);

  async function handleSaveClinic() {
    if (!clinicName.trim()) return toast(t("setup.required"), { kind: "error" });
    await attempt(async () => {
      await save({ clinicName, psychologistName });
      await updateSettings({ ruc, address, phone: clinicPhone });
    }, t("feedback.saved"));
  }

  async function handleSaveSessionPolicy() {
    const percent = Number(noShowText.replace(",", "."));
    if (!/^\d+([.,]\d+)?$/.test(noShowText) || percent < 0 || percent > 100) return toast(t("errors.noShowPercent"), { kind: "error" });
    if (defaultLink.trim() && !/^https:\/\/\S+$/.test(defaultLink.trim())) return toast(t("sessionType.invalidLink"), { kind: "error" });
    await attempt(() => updateSettings({ noShowFeePercent: percent, defaultVideoLink: defaultLink }), t("feedback.saved"));
  }

  async function handleSaveTemplate(next: string) {
    // Saving the default text stores "" so it follows the language if it changes later.
    const ok = await attempt(() => updateSettings({ reminderTemplate: next.trim() === t("reminder.message") ? "" : next }), t("feedback.saved"));
    if (ok) setTemplate(next.trim() ? next : t("reminder.message"));
  }

  async function handleExportBackup() {
    if (backupPassword.length < 8) return toast(t("backup.tooShort"), { kind: "error" });
    if (backupPassword !== backupPassword2) return toast(t("backup.mismatch"), { kind: "error" });
    const file = await attempt(() => exportEncryptedBackup(backupPassword));
    if (!file) return;
    setLastBackupAt(new Date().toISOString());
    setBackupPassword("");
    setBackupPassword2("");
    toast(t("backup.exported", { file }));
  }

  async function handleRestoreBackup() {
    if (backupPassword.length < 8) return toast(t("backup.tooShort"), { kind: "error" });
    const fileText = await pickBackupFile();
    if (!fileText) return;
    let backup;
    try {
      backup = await openEncryptedBackup(fileText, backupPassword);
    } catch (e: any) {
      return toast(e?.message === "WRONG_PASSWORD" ? t("backup.wrongPassword") : t("backup.notABackup"), { kind: "error" });
    }
    const ok = await askConfirm(t("backup.restore"), t("backup.restoreConfirm", { date: stamp(backup.exportedAt.toISOString()), ...backup.counts }), t("backup.restore"), t("common.cancel"), true);
    if (!ok) return;
    try {
      await backup.restore();
      await flush();
      toast(t("backup.restored"));
      setTimeout(() => window.location.reload(), 800);
    } catch (e) {
      // A failure after the password was accepted is not "not a backup": say what happened.
      toast(errorMessage(e), { kind: "error" });
    }
  }

  async function handleChangePassword() {
    if (newPw.length < 8) return toast(t("vault.tooShort"), { kind: "error" });
    if (newPw !== newPw2) return toast(t("vault.mismatch"), { kind: "error" });
    const changed = await attempt(() => changePassword(currentPw, newPw));
    if (changed === false) return toast(t("vault.wrongPassword"), { kind: "error" });
    if (!changed) return;
    setCurrentPw("");
    setNewPw("");
    setNewPw2("");
    toast(t("vault.passwordChanged"));
  }

  async function handleNewRecoveryCode() {
    if (!(await askConfirm(t("vault.newRecoveryCode"), t("vault.newRecoveryConfirm")))) return;
    const code = await attempt(() => regenerateRecoveryCode());
    if (code) setShownRecoveryCode(code);
  }

  async function handleRemoveException(e: CalendarException) {
    if (!(await askConfirm(t(`dayOff.kind${e.kind}`), t("dayOff.settingsRemoveConfirm"), t("common.delete"), t("common.cancel"), true))) return;
    await attempt(() => removeDayOff(e), t("feedback.dayUpdated"));
  }

  async function changeCurrency(next: "PYG" | "USD") {
    if (next === currency) return;
    // Amounts are stored as numbers: switching only changes the symbol, it does not convert.
    if (!(await askConfirm(t("settings.currency"), t("settings.currencyConfirm")))) return;
    setCurrency(next);
    toast(t("feedback.saved"));
  }

  const sampleTime = new Date();
  sampleTime.setHours(15, 0, 0, 0);
  const templatePreview = renderReminderTemplate(template, {
    nombre: t("settings.samplePatient"),
    fecha: formatDate(sampleTime),
    hora: formatTime(sampleTime),
    profesional: psychologistName || clinicName,
    enlace: "https://meet.google.com/abc-defg-hij",
  });

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Segmented
        value={group}
        onChange={setGroup}
        options={[
          { value: "practice", label: t("settings.groupPractice") },
          { value: "agenda", label: t("settings.groupAgenda") },
          { value: "security", label: t("settings.groupSecurity") },
          { value: "preferences", label: t("settings.groupPreferences") },
        ]}
      />

      {group === "practice" && (
        <Section title={t("settings.clinic")} footer={<Button label={t("common.save")} onPress={handleSaveClinic} />}>
          <Field label={t("settings.clinicName")} value={clinicName} onChangeText={setClinicName} placeholder={t("setup.clinicNamePlaceholder")} />
          <Field label={t("settings.psychologistName")} value={psychologistName} onChangeText={setPsychologistName} placeholder={t("setup.psychologistPlaceholder")} />
          <Field label={t("settings.ruc")} value={ruc} onChangeText={setRuc} placeholder="1234567-8" />
          <Field label={t("settings.address")} value={address} onChangeText={setAddress} />
          <Field label={t("settings.phone")} value={clinicPhone} onChangeText={setClinicPhone} />
        </Section>
      )}

      {group === "agenda" && (
        <>
          <Section title={t("sessionType.title")}>
            {sessionTypes.length === 0 && <Text style={styles.muted}>{t("settings.noSessionTypes")}</Text>}
            {sessionTypes.length > 0 && (
              <View style={styles.list}>
                {sessionTypes.map((ty, i) => (
                  <View key={ty.id} style={[styles.listRow, i > 0 && styles.divider]}>
                    <Text style={[styles.rowText, !ty.isActive && styles.inactive]}>
                      {ty.name} · {ty.duration} min · {ty.fee > 0 ? formatCurrency(ty.fee) : t("sessionType.patientFee")}
                      {ty.isOnline ? ` · ${t("sessionType.onlineShort")}` : ""}
                      {!ty.isActive ? ` · ${t("sessionType.inactive")}` : ""}
                    </Text>
                    <Button size="sm" variant="ghost" icon="edit-2" label={t("common.edit")} onPress={() => setEditingType({ type: ty })} />
                  </View>
                ))}
              </View>
            )}
            <Button size="sm" variant="secondary" icon="plus" label={t("sessionType.new")} onPress={() => setEditingType({ type: null })} style={styles.start} />
          </Section>

          <Section title={t("noShow.title")} hint={t("noShow.text")} footer={<Button label={t("common.save")} onPress={handleSaveSessionPolicy} testID="save-session-policy" />}>
            <View style={styles.inline}>
              <Segmented value={["0", "50", "100"].includes(noShowText) ? noShowText : ""} onChange={setNoShowText} options={["0", "50", "100"].map((v) => ({ value: v, label: `${v}%` }))} />
              <TextInput
                style={[inputStyle, styles.percent]}
                value={noShowText}
                onChangeText={(v) => setNoShowText(v.replace(/[^\d.,]/g, ""))}
                keyboardType="numeric"
                placeholder={t("noShow.custom")}
                accessibilityLabel={t("noShow.custom")}
              />
            </View>
            <Field label={t("noShow.defaultLink")} value={defaultLink} onChangeText={setDefaultLink} autoCapitalize="none" placeholder="https://meet.google.com/…" />
          </Section>

          <Section
            title={t("reminder.templateTitle")}
            hint={t("reminder.templateHelp")}
            footer={
              <>
                <Button variant="ghost" label={t("reminder.reset")} onPress={() => handleSaveTemplate(t("reminder.message"))} />
                <Button label={t("common.save")} onPress={() => handleSaveTemplate(template)} testID="save-reminder-template" />
              </>
            }
          >
            <Field label={t("reminder.templateTitle")} value={template} onChangeText={setTemplate} multiline testID="reminder-template" />
            <View style={styles.group}>
              <FieldLabel>{t("reminder.preview")}</FieldLabel>
              <Text style={styles.preview}>{templatePreview}</Text>
            </View>
          </Section>

          <Section title={t("dayOff.settingsTitle")}>
            {exceptions.length === 0 ? (
              <Text style={styles.muted}>{t("dayOff.settingsEmpty")}</Text>
            ) : (
              <View style={styles.list}>
                {exceptions.map((e, i) => (
                  <View key={e.id} style={[styles.listRow, i > 0 && styles.divider]}>
                    <View style={styles.flex}>
                      <Text style={styles.rowText}>
                        {t(`dayOff.kind${e.kind}`)}: {formatDate(fromDateKey(e.startDate)!)}
                        {e.endDate !== e.startDate ? ` – ${formatDate(fromDateKey(e.endDate)!)}` : ""}
                      </Text>
                      {e.note ? <Text style={styles.muted}>{e.note}</Text> : null}
                    </View>
                    <Button size="sm" variant="ghost" icon="trash-2" label={t("common.delete")} onPress={() => handleRemoveException(e)} />
                  </View>
                ))}
              </View>
            )}
          </Section>
        </>
      )}

      {group === "security" && (
        <>
          {vaultActive && (
            <Section title={t("vault.securityTitle")} hint={t("vault.securityText")}>
              <View style={styles.group}>
                <FieldLabel>{t("vault.autoLock")}</FieldLabel>
                <Segmented value={autoLockMinutes} onChange={setAutoLockMinutes} options={AUTO_LOCK_OPTIONS.map((m) => ({ value: m, label: t("vault.minutes", { n: m }) }))} />
              </View>
              <Button variant="secondary" icon="lock" label={t("vault.lockNow")} onPress={() => lockNow()} style={styles.start} />

              <Text style={styles.subheading}>{t("vault.changePassword")}</Text>
              <Field label={t("vault.currentPassword")} value={currentPw} onChangeText={setCurrentPw} secureTextEntry autoComplete="current-password" />
              <View style={styles.inline}>
                <Field containerStyle={styles.flex} label={t("vault.newPassword")} value={newPw} onChangeText={setNewPw} secureTextEntry autoComplete="new-password" />
                <Field containerStyle={styles.flex} label={t("vault.passwordConfirm")} value={newPw2} onChangeText={setNewPw2} secureTextEntry autoComplete="new-password" />
              </View>
              <Button label={t("vault.changePassword")} onPress={handleChangePassword} style={styles.start} />

              <Text style={styles.subheading}>{t("vault.recoveryTitle")}</Text>
              <Button variant="secondary" label={t("vault.newRecoveryCode")} onPress={handleNewRecoveryCode} style={styles.start} />
              {shownRecoveryCode && (
                <Text style={styles.code} selectable>
                  {shownRecoveryCode}
                </Text>
              )}
              <Text style={styles.muted}>{escrowAvailable() ? t("vault.escrowOn") : t("vault.escrowOff")}</Text>
            </Section>
          )}

          <AutoBackupSection />

          <Section title={t("backup.title")} hint={t("backup.explain")}>
            <Text style={styles.rowText}>{lastBackupAt ? t("backup.lastBackup", { date: stamp(lastBackupAt) }) : t("backup.never")}</Text>
            {backupSupported ? (
              <>
                <View style={styles.inline}>
                  <Field containerStyle={styles.flex} label={t("backup.password")} value={backupPassword} onChangeText={setBackupPassword} secureTextEntry autoComplete="new-password" />
                  <Field containerStyle={styles.flex} label={t("backup.passwordConfirm")} value={backupPassword2} onChangeText={setBackupPassword2} secureTextEntry autoComplete="new-password" />
                </View>
                <View style={styles.actions}>
                  <Button icon="download" label={t("backup.export")} onPress={handleExportBackup} />
                  <Button variant="secondary" icon="upload" label={t("backup.restore")} onPress={handleRestoreBackup} />
                </View>
              </>
            ) : (
              <Text style={styles.muted}>{t("backup.webOnly")}</Text>
            )}
          </Section>
        </>
      )}

      {group === "preferences" && (
        <>
          <Section title={t("settings.appearance")} hint={t("settings.appearanceHint")}>
            <Segmented<Appearance>
              value={appearance}
              onChange={setAppearance}
              options={[
                { value: "system", label: t("settings.appearanceSystem") },
                { value: "light", label: t("settings.appearanceLight") },
                { value: "dark", label: t("settings.appearanceDark") },
              ]}
            />
          </Section>
          <Section title={t("settings.language")}>
            <Segmented<Language>
              value={lang}
              onChange={setLanguage}
              options={[
                { value: "es", label: t("settings.spanish") },
                { value: "en", label: t("settings.english") },
                { value: "it", label: t("settings.italian") },
              ]}
            />
          </Section>
          <Section title={t("settings.currency")}>
            <Segmented
              value={currency}
              onChange={changeCurrency}
              options={[
                { value: "PYG", label: t("settings.currencyPYG") },
                { value: "USD", label: t("settings.currencyUSD") },
              ]}
            />
          </Section>
          <Section title={t("birthday.title")} hint={t("birthday.show")}>
            <Segmented
              value={showBirthdays ? "on" : "off"}
              onChange={(v) => setShowBirthdays(v === "on")}
              options={[
                { value: "on", label: t("birthday.shown") },
                { value: "off", label: t("birthday.hidden") },
              ]}
            />
          </Section>
          <Section title={t("settings.about")}>
            <Text style={styles.rowText}>
              Consientemente · {t("settings.version")} {getDesktop()?.version ?? t("settings.webVersion")}
            </Text>
            <Text style={styles.muted}>{t("settings.aboutText")}</Text>
          </Section>
        </>
      )}

      <SessionTypeModal visible={editingType !== null} type={editingType?.type ?? null} onClose={() => setEditingType(null)} />
    </ScrollView>
  );
}

function Section({ title, hint, children, footer }: { title: string; hint?: string; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <View>
        <Text style={styles.sectionTitle}>{title}</Text>
        {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      </View>
      {children}
      {footer ? <View style={styles.footer}>{footer}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: 24, paddingBottom: 48, gap: 20, maxWidth: 760, width: "100%", alignSelf: "center" },
  flex: { flex: 1 },
  section: { gap: 12, paddingBottom: 20, borderBottomWidth: 1, borderBottomColor: colors.border },
  sectionTitle: { ...type.heading, color: colors.text },
  hint: { fontSize: 13, color: colors.textSecondary, marginTop: 4, lineHeight: 19 },
  subheading: { fontSize: 14, fontWeight: "600", color: colors.text, marginTop: 8 },
  footer: { flexDirection: "row", justifyContent: "flex-end", gap: 8 },
  group: { gap: 6 },
  inline: { flexDirection: "row", alignItems: "flex-end", gap: 12, flexWrap: "wrap" },
  percent: { width: 110 },
  actions: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  start: { alignSelf: "flex-start" },
  list: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border },
  listRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8, paddingLeft: 16, paddingRight: 8 },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  rowText: { flex: 1, fontSize: 14, color: colors.text },
  inactive: { color: colors.textMuted },
  muted: { fontSize: 13, color: colors.textSecondary },
  preview: { fontSize: 14, color: colors.text, backgroundColor: colors.surfaceMuted, borderRadius: radius.md, padding: 12, lineHeight: 20 },
  code: { fontSize: 18, fontWeight: "600", letterSpacing: 1, color: colors.text, backgroundColor: colors.warningLight, borderRadius: radius.md, padding: 12, textAlign: "center", fontFamily: "monospace" },
});
