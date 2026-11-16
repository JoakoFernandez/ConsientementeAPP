import React, { useEffect } from "react";
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, TextInput } from "react-native";
import { useSyncStore } from "../../src/stores/syncStore";
import { useSettingsStore, Currency } from "../../src/stores/settingsStore";
import { useClinicStore } from "../../src/stores/clinicStore";
import { useCalendarExceptionStore } from "../../src/stores/calendarExceptionStore";
import { removeDayOff } from "../../src/utils/dayOff";
import { askConfirm, showAlert } from "../../src/utils/alert";
import { exportEncryptedBackup, isBackupSupported, openEncryptedBackup, pickBackupFile } from "../../src/utils/backup";
import { flushStorage } from "../../src/adapters/localStorage/storage";
import {
  changePassword,
  escrowAvailable,
  lockNow,
  regenerateRecoveryCode,
  vaultExists,
} from "../../src/adapters/localStorage/vault";
import { AUTO_LOCK_OPTIONS } from "../../src/stores/settingsStore";
import { useSessionTypeStore } from "../../src/stores/sessionTypeStore";
import { SessionTypeModal } from "../../src/components/SessionTypeModal";
import { SessionType } from "@consientemente/core";
import { formatCurrency } from "../../src/utils/formatters";
import { renderReminderTemplate } from "@consientemente/core";
import { formatTime } from "../../src/utils/date";
import { formatDate, fromDateKey } from "../../src/utils/date";
import { CalendarException } from "@consientemente/core";
import { setLanguage, t, Language, useLanguage } from "../../src/i18n";
import { AutoBackupSection } from "../../src/components/AutoBackupSection";
import { getDesktop } from "../../src/utils/desktop";
import { useState } from "react";
import { colors, radius, cardShadow } from "../../src/theme";

export default function Settings() {
  const { lastSync, syncing, syncNow, getStatus } = useSyncStore();
  const {
    currency, setCurrency, showBirthdays, setShowBirthdays, lastBackupAt, setLastBackupAt, autoLockMinutes, setAutoLockMinutes,
  } = useSettingsStore();
  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [newPw2, setNewPw2] = useState("");
  const [shownRecoveryCode, setShownRecoveryCode] = useState<string | null>(null);
  const vaultActive = vaultExists();
  const [backupPassword, setBackupPassword] = useState("");
  const [backupPassword2, setBackupPassword2] = useState("");
  const [backupBusy, setBackupBusy] = useState(false);
  const backupSupported = isBackupSupported();
  const { profile, save, updateSettings } = useClinicStore();
  const [ruc, setRuc] = useState(profile?.ruc ?? "");
  const [address, setAddress] = useState(profile?.address ?? "");
  const [clinicPhone, setClinicPhone] = useState(profile?.phone ?? "");
  const { types: sessionTypes, load: loadSessionTypes } = useSessionTypeStore();
  const [editingType, setEditingType] = useState<{ type: SessionType | null } | null>(null);
  const [noShowText, setNoShowText] = useState(String(profile?.noShowFeePercent ?? 0));
  const [defaultLink, setDefaultLink] = useState(profile?.defaultVideoLink ?? "");
  const [template, setTemplate] = useState(profile?.reminderTemplate || t("reminder.message"));
  const { exceptions, load: loadExceptions } = useCalendarExceptionStore();
  const lang = useLanguage((s) => s.language);
  const [clinicName, setClinicName] = useState(profile?.clinicName ?? "");
  const [psychologistName, setPsychologistName] = useState(profile?.psychologistName ?? "");

  useEffect(() => { getStatus(); loadExceptions(); loadSessionTypes(); }, []);

  async function handleSaveTemplate(next: string) {
    // Saving the default text stores "" so it follows the language if it changes later.
    await updateSettings({ reminderTemplate: next.trim() === t("reminder.message") ? "" : next });
    setTemplate(next.trim() ? next : t("reminder.message"));
    showAlert(t("reminder.templateTitle"), t("settings.saved"));
  }

  const sampleTime = new Date();
  sampleTime.setHours(15, 0, 0, 0);
  const templatePreview = renderReminderTemplate(template, {
    nombre: "Ana",
    fecha: formatDate(sampleTime),
    hora: formatTime(sampleTime),
    profesional: psychologistName || clinicName,
    enlace: "https://meet.google.com/abc-defg-hij",
  });

  async function handleSaveSessionPolicy() {
    const percent = Number(noShowText.replace(",", "."));
    if (defaultLink.trim() && !/^https:\/\/\S+$/.test(defaultLink.trim())) return showAlert(t("common.error"), t("sessionType.invalidLink"));
    try {
      await updateSettings({ noShowFeePercent: percent, defaultVideoLink: defaultLink });
      showAlert(t("noShow.title"), t("settings.saved"));
    } catch (e: any) {
      showAlert(t("common.error"), e?.message || String(e));
    }
  }

  async function handleExportBackup() {
    if (backupPassword.length < 8) return showAlert(t("common.error"), t("backup.tooShort"));
    if (backupPassword !== backupPassword2) return showAlert(t("common.error"), t("backup.mismatch"));
    setBackupBusy(true);
    try {
      const file = await exportEncryptedBackup(backupPassword);
      setLastBackupAt(new Date().toISOString());
      setBackupPassword("");
      setBackupPassword2("");
      showAlert(t("backup.title"), t("backup.exported", { file }));
    } catch (e: any) {
      showAlert(t("common.error"), e?.message || String(e));
    } finally {
      setBackupBusy(false);
    }
  }

  async function handleRestoreBackup() {
    if (backupPassword.length < 8) return showAlert(t("common.error"), t("backup.tooShort"));
    const fileText = await pickBackupFile();
    if (!fileText) return;
    setBackupBusy(true);
    try {
      const backup = await openEncryptedBackup(fileText, backupPassword);
      const ok = await askConfirm(
        t("backup.restore"),
        t("backup.restoreConfirm", { date: backup.exportedAt.toLocaleString(), ...backup.counts }),
        t("common.confirm"),
        t("common.cancel")
      );
      if (!ok) return;
      await backup.restore();
      await flushStorage();
      showAlert(t("backup.title"), t("backup.restored"));
      window.location.reload();
    } catch (e: any) {
      const msg = e?.message === "WRONG_PASSWORD" ? t("backup.wrongPassword") : t("backup.notABackup");
      showAlert(t("common.error"), msg);
    } finally {
      setBackupBusy(false);
    }
  }

  async function handleChangePassword() {
    if (newPw.length < 8) return showAlert(t("common.error"), t("vault.tooShort"));
    if (newPw !== newPw2) return showAlert(t("common.error"), t("vault.mismatch"));
    if (!(await changePassword(currentPw, newPw))) return showAlert(t("common.error"), t("vault.wrongPassword"));
    setCurrentPw("");
    setNewPw("");
    setNewPw2("");
    showAlert(t("vault.securityTitle"), t("vault.passwordChanged"));
  }

  async function handleNewRecoveryCode() {
    if (!(await askConfirm(t("vault.newRecoveryCode"), t("vault.newRecoveryConfirm"), t("common.confirm"), t("common.cancel")))) return;
    setShownRecoveryCode(await regenerateRecoveryCode());
  }

  async function handleRemoveException(e: CalendarException) {
    const ok = await askConfirm(t(`dayOff.kind${e.kind}`), t("dayOff.settingsRemoveConfirm"), t("common.confirm"), t("common.cancel"));
    if (ok) await removeDayOff(e);
  }
  useEffect(() => {
    if (profile) {
      setClinicName(profile.clinicName);
      setPsychologistName(profile.psychologistName);
      setRuc(profile.ruc);
      setAddress(profile.address);
      setClinicPhone(profile.phone);
      setNoShowText(String(profile.noShowFeePercent));
      setDefaultLink(profile.defaultVideoLink);
      setTemplate(profile.reminderTemplate || t("reminder.message"));
    }
  }, [profile]);

  async function handleSaveClinic() {
    if (!clinicName.trim()) return showAlert(t("common.error"), t("setup.required"));
    await save({ clinicName, psychologistName });
    await updateSettings({ ruc, address, phone: clinicPhone });
    showAlert(t("settings.clinic"), t("settings.saved"));
  }

  function changeLanguage(l: Language) {
    setLanguage(l);
  }

  return (
    <ScrollView style={styles.container}>
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{t("settings.clinic")}</Text>
        <Text style={styles.label}>{t("settings.clinicName")}</Text>
        <TextInput
          style={styles.input}
          value={clinicName}
          onChangeText={setClinicName}
          placeholder="Centro de Psicología Paz"
          placeholderTextColor={colors.textMuted}
        />
        <Text style={styles.label}>{t("settings.psychologistName")}</Text>
        <TextInput
          style={styles.input}
          value={psychologistName}
          onChangeText={setPsychologistName}
          placeholder="Lic. María González"
          placeholderTextColor={colors.textMuted}
        />
        <Text style={styles.label}>{t("settings.ruc")}</Text>
        <TextInput style={styles.input} value={ruc} onChangeText={setRuc} placeholder="1234567-8" placeholderTextColor={colors.textMuted} />
        <Text style={styles.label}>{t("settings.address")}</Text>
        <TextInput style={styles.input} value={address} onChangeText={setAddress} placeholderTextColor={colors.textMuted} />
        <Text style={styles.label}>{t("settings.phone")}</Text>
        <TextInput style={styles.input} value={clinicPhone} onChangeText={setClinicPhone} placeholderTextColor={colors.textMuted} />
        <TouchableOpacity style={styles.saveBtn} onPress={handleSaveClinic}>
          <Text style={styles.saveBtnText}>{t("common.save")}</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{t("sessionType.title")}</Text>
        {sessionTypes.map((ty) => (
          <View key={ty.id} style={styles.exceptionRow}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.infoText, !ty.isActive && { color: colors.textMuted }]}>
                {ty.name} · {ty.duration} min · {ty.fee > 0 ? formatCurrency(ty.fee) : t("sessionType.patientFee")}
                {ty.isOnline ? " · Online" : ""}
                {!ty.isActive ? ` · ${t("sessionType.inactive")}` : ""}
              </Text>
            </View>
            <TouchableOpacity onPress={() => setEditingType({ type: ty })} style={styles.removeBtn}>
              <Text style={[styles.removeText, { color: colors.primaryDark }]}>{t("common.edit")}</Text>
            </TouchableOpacity>
          </View>
        ))}
        <TouchableOpacity style={[styles.langBtn, { marginTop: 10 }]} onPress={() => setEditingType({ type: null })}>
          <Text style={styles.langText}>+ {t("sessionType.new")}</Text>
        </TouchableOpacity>

        <Text style={[styles.sectionTitle, { marginTop: 18 }]}>{t("noShow.title")}</Text>
        <Text style={styles.syncLabel}>{t("noShow.text")}</Text>
        <View style={[styles.langRow, { marginTop: 8 }]}>
          {["0", "50", "100"].map((v) => (
            <TouchableOpacity key={v} style={[styles.langBtn, noShowText === v && styles.langActive]} onPress={() => setNoShowText(v)}>
              <Text style={[styles.langText, noShowText === v && styles.langTextActive]}>{v}%</Text>
            </TouchableOpacity>
          ))}
          <TextInput
            style={[styles.input, { flex: 1 }]}
            value={noShowText}
            onChangeText={(v) => setNoShowText(v.replace(/[^\d.,]/g, ""))}
            keyboardType="numeric"
            placeholder={t("noShow.custom")}
            placeholderTextColor={colors.textMuted}
          />
        </View>
        <Text style={styles.label}>{t("noShow.defaultLink")}</Text>
        <TextInput
          style={styles.input}
          value={defaultLink}
          onChangeText={setDefaultLink}
          autoCapitalize="none"
          placeholder="https://meet.google.com/…"
          placeholderTextColor={colors.textMuted}
        />
        <TouchableOpacity style={styles.saveBtn} onPress={handleSaveSessionPolicy} testID="save-session-policy">
          <Text style={styles.saveBtnText}>{t("common.save")}</Text>
        </TouchableOpacity>
      </View>
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{t("reminder.templateTitle")}</Text>
        <Text style={styles.syncLabel}>{t("reminder.templateHelp")}</Text>
        <TextInput
          style={[styles.input, { minHeight: 90, marginTop: 8, textAlignVertical: "top" }]}
          value={template}
          onChangeText={setTemplate}
          multiline
          testID="reminder-template"
        />
        <Text style={styles.label}>{t("reminder.preview")}</Text>
        <Text style={styles.previewBox}>{templatePreview}</Text>
        <View style={[styles.langRow, { marginTop: 10 }]}>
          <TouchableOpacity style={[styles.langBtn, styles.langActive]} onPress={() => handleSaveTemplate(template)} testID="save-reminder-template">
            <Text style={[styles.langText, styles.langTextActive]}>{t("common.save")}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.langBtn} onPress={() => handleSaveTemplate(t("reminder.message"))}>
            <Text style={styles.langText}>{t("reminder.reset")}</Text>
          </TouchableOpacity>
        </View>
      </View>

      <SessionTypeModal visible={editingType !== null} type={editingType?.type ?? null} onClose={() => setEditingType(null)} />

      {vaultActive && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t("vault.securityTitle")}</Text>
          <Text style={styles.syncLabel}>{t("vault.securityText")}</Text>
          <Text style={styles.label}>{t("vault.autoLock")}</Text>
          <View style={styles.langRow}>
            {AUTO_LOCK_OPTIONS.map((m) => (
              <TouchableOpacity key={m} style={[styles.langBtn, autoLockMinutes === m && styles.langActive]} onPress={() => setAutoLockMinutes(m)}>
                <Text style={[styles.langText, autoLockMinutes === m && styles.langTextActive]}>{t("vault.minutes", { n: m })}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <TouchableOpacity style={styles.saveBtn} onPress={() => lockNow()}>
            <Text style={styles.saveBtnText}>{t("vault.lockNow")}</Text>
          </TouchableOpacity>

          <Text style={[styles.label, { marginTop: 16 }]}>{t("vault.changePassword")}</Text>
          <TextInput style={styles.input} value={currentPw} onChangeText={setCurrentPw} secureTextEntry autoComplete="current-password" placeholder={t("vault.currentPassword")} placeholderTextColor={colors.textMuted} />
          <TextInput style={[styles.input, { marginTop: 6 }]} value={newPw} onChangeText={setNewPw} secureTextEntry autoComplete="new-password" placeholder={t("vault.newPassword")} placeholderTextColor={colors.textMuted} />
          <TextInput style={[styles.input, { marginTop: 6 }]} value={newPw2} onChangeText={setNewPw2} secureTextEntry autoComplete="new-password" placeholder={t("vault.passwordConfirm")} placeholderTextColor={colors.textMuted} />
          <TouchableOpacity style={styles.saveBtn} onPress={handleChangePassword}>
            <Text style={styles.saveBtnText}>{t("vault.changePassword")}</Text>
          </TouchableOpacity>

          <TouchableOpacity style={[styles.langBtn, { marginTop: 12 }]} onPress={handleNewRecoveryCode}>
            <Text style={styles.langText}>{t("vault.newRecoveryCode")}</Text>
          </TouchableOpacity>
          {shownRecoveryCode && (
            <Text style={styles.recoveryCode} selectable>{shownRecoveryCode}</Text>
          )}
          <Text style={[styles.syncLabel, { marginTop: 10 }]}>{escrowAvailable() ? t("vault.escrowOn") : t("vault.escrowOff")}</Text>
        </View>
      )}

      <AutoBackupSection />

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{t("backup.title")}</Text>
        <Text style={styles.syncLabel}>{t("backup.explain")}</Text>
        <Text style={[styles.infoText, { marginTop: 8 }]}>
          {lastBackupAt ? t("backup.lastBackup", { date: new Date(lastBackupAt).toLocaleString() }) : t("backup.never")}
        </Text>
        {backupSupported ? (
          <>
            <Text style={styles.label}>{t("backup.password")}</Text>
            <TextInput
              style={styles.input}
              value={backupPassword}
              onChangeText={setBackupPassword}
              secureTextEntry
              autoComplete="new-password"
              placeholder="••••••••"
              placeholderTextColor={colors.textMuted}
            />
            <Text style={styles.label}>{t("backup.passwordConfirm")}</Text>
            <TextInput
              style={styles.input}
              value={backupPassword2}
              onChangeText={setBackupPassword2}
              secureTextEntry
              autoComplete="new-password"
              placeholder="••••••••"
              placeholderTextColor={colors.textMuted}
            />
            <View style={[styles.langRow, { marginTop: 12 }]}>
              <TouchableOpacity style={[styles.langBtn, styles.langActive]} onPress={handleExportBackup} disabled={backupBusy}>
                <Text style={[styles.langText, styles.langTextActive]}>{backupBusy ? t("backup.working") : t("backup.export")}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.langBtn} onPress={handleRestoreBackup} disabled={backupBusy}>
                <Text style={styles.langText}>{t("backup.restore")}</Text>
              </TouchableOpacity>
            </View>
          </>
        ) : (
          <Text style={styles.syncLabel}>{t("backup.webOnly")}</Text>
        )}
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{t("dayOff.settingsTitle")}</Text>
        {exceptions.length === 0 ? (
          <Text style={styles.syncLabel}>{t("dayOff.settingsEmpty")}</Text>
        ) : (
          exceptions.map((e) => (
            <View key={e.id} style={styles.exceptionRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.infoText}>
                  {t(`dayOff.kind${e.kind}`)}: {formatDate(fromDateKey(e.startDate)!)}
                  {e.endDate !== e.startDate ? ` – ${formatDate(fromDateKey(e.endDate)!)}` : ""}
                </Text>
                {e.note ? <Text style={styles.syncLabel}>{e.note}</Text> : null}
              </View>
              <TouchableOpacity onPress={() => handleRemoveException(e)} style={styles.removeBtn}>
                <Text style={styles.removeText}>{t("common.delete")}</Text>
              </TouchableOpacity>
            </View>
          ))
        )}
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{t("settings.language")}</Text>
        <View style={styles.langRow}>
          <TouchableOpacity
            style={[styles.langBtn, lang === "es" && styles.langActive]}
            onPress={() => changeLanguage("es")}
          >
            <Text style={[styles.langText, lang === "es" && styles.langTextActive]}>{t("settings.spanish")}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.langBtn, lang === "en" && styles.langActive]}
            onPress={() => changeLanguage("en")}
          >
            <Text style={[styles.langText, lang === "en" && styles.langTextActive]}>{t("settings.english")}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.langBtn, lang === "it" && styles.langActive]}
            onPress={() => changeLanguage("it")}
          >
            <Text style={[styles.langText, lang === "it" && styles.langTextActive]}>{t("settings.italian")}</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{t("settings.sync")}</Text>
        <View style={styles.syncRow}>
          <Text style={styles.syncLabel}>
            {t("settings.lastSync")}: {lastSync ? lastSync.toLocaleString() : t("settings.never")}
          </Text>
          <TouchableOpacity style={styles.syncBtn} onPress={syncNow} disabled={syncing}>
            <Text style={styles.syncBtnText}>{syncing ? "..." : t("settings.syncNow")}</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{t("settings.currency")}</Text>
        <View style={styles.langRow}>
          <TouchableOpacity
            style={[styles.langBtn, currency === "PYG" && styles.langActive]}
            onPress={() => setCurrency("PYG")}
          >
            <Text style={[styles.langText, currency === "PYG" && styles.langTextActive]}>Guaraníes (Gs.)</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.langBtn, currency === "USD" && styles.langActive]}
            onPress={() => setCurrency("USD")}
          >
            <Text style={[styles.langText, currency === "USD" && styles.langTextActive]}>Dólares ($)</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{t("birthday.title")}</Text>
        <Text style={styles.syncLabel}>{t("birthday.show")}</Text>
        <View style={[styles.langRow, { marginTop: 8 }]}>
          {[true, false].map((v) => (
            <TouchableOpacity
              key={String(v)}
              style={[styles.langBtn, showBirthdays === v && styles.langActive]}
              onPress={() => setShowBirthdays(v)}
            >
              <Text style={[styles.langText, showBirthdays === v && styles.langTextActive]}>
                {v ? t("birthday.shown") : t("birthday.hidden")}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{t("settings.about")}</Text>
        <Text style={styles.infoText}>Consientemente {t("settings.version")} {getDesktop()?.version ?? "1.0.0"}</Text>
        <Text style={styles.infoText}>{t("settings.aboutText")}</Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  section: { backgroundColor: colors.surface, margin: radius.md, borderRadius: radius.md, padding: radius.lg, ...cardShadow },
  sectionTitle: { fontSize: 16, fontWeight: "700", color: colors.text, marginBottom: radius.md },
  langRow: { flexDirection: "row", gap: 8 },
  langBtn: { flex: 1, paddingVertical: 10, borderRadius: radius.sm, backgroundColor: colors.surfaceMuted, alignItems: "center" },
  langActive: { backgroundColor: colors.primary },
  langText: { fontSize: 14, fontWeight: "600", color: colors.textSecondary },
  langTextActive: { color: colors.white },
  syncRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  syncLabel: { fontSize: 13, color: colors.textSecondary, flex: 1 },
  syncBtn: { backgroundColor: colors.primary, borderRadius: radius.sm, paddingHorizontal: 16, paddingVertical: 8 },
  syncBtnText: { color: colors.white, fontWeight: "600", fontSize: 13 },
  infoText: { fontSize: 14, color: colors.text, marginBottom: 4 },
  label: { fontSize: 12, color: colors.textSecondary, marginTop: 8, marginBottom: 4, fontWeight: "600" },
  input: {
    backgroundColor: colors.surfaceSoft, borderRadius: radius.sm, paddingHorizontal: 12, paddingVertical: 10,
    fontSize: 14, borderWidth: 1, borderColor: colors.border, color: colors.text,
  },
  saveBtn: {
    backgroundColor: colors.primary, borderRadius: radius.sm, paddingVertical: 10, alignItems: "center", marginTop: 12,
  },
  saveBtnText: { color: colors.white, fontWeight: "700", fontSize: 14 },
  previewBox: {
    fontSize: 14, color: colors.text, backgroundColor: colors.successLight, borderRadius: radius.sm, padding: 10, lineHeight: 20,
  },
  recoveryCode: {
    fontSize: 18, fontWeight: "700", letterSpacing: 2, textAlign: "center", color: colors.text, marginTop: 10,
    paddingVertical: 10, backgroundColor: colors.warningLight, borderRadius: radius.sm,
  },
  exceptionRow: {
    flexDirection: "row", alignItems: "center", paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  removeBtn: { paddingHorizontal: 8, paddingVertical: 4 },
  removeText: { color: colors.danger, fontSize: 12, fontWeight: "600" },
});
