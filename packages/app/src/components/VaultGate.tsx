import React, { useEffect, useRef, useState } from "react";
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, Platform, ActivityIndicator } from "react-native";
import { t } from "../i18n";
import { colors, radius, cardShadow } from "../theme";
import { useSettingsStore } from "../stores/settingsStore";
import { backupBeforeQuit, restoreSnapshot, runAutoBackupIfDue } from "../utils/autoBackup";
import { pickBackupFile } from "../utils/backup";
import { isDesktop } from "../utils/desktop";
import { askConfirm } from "../utils/alert";
import {
  createVault,
  escrowAvailable,
  isVaultSupported,
  legacyTables,
  lockNow,
  recoveryRequest,
  unlockWithPassword,
  unlockWithRecoveryCode,
  unlockWithSupportKey,
  vaultExists,
} from "../adapters/localStorage/vault";

type GateState = "loading" | "unsupported" | "setup" | "recovery-code" | "locked" | "unlocked";
const MIN_PASSWORD = 8;
const MAX_ATTEMPTS = 5;
const LOCKOUT_SECONDS = 30;

/**
 * Web only: nothing below this gate renders (and no data is readable) until the encrypted vault is
 * unlocked. Native keeps its own sqlite storage and is passed through.
 */
export function VaultGate({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<GateState>("loading");
  const [recoveryCode, setRecoveryCode] = useState("");

  useEffect(() => {
    if (Platform.OS !== "web") return setState("unlocked");
    if (!isVaultSupported()) return setState("unsupported");
    setState(vaultExists() ? "locked" : "setup");
  }, []);

  // Desktop: daily snapshot of the encrypted data (works while locked), and a last one on close.
  useEffect(() => {
    if (!isDesktop()) return;
    (window as any).__consientementeBeforeQuit = backupBeforeQuit;
    runAutoBackupIfDue();
    const timer = setInterval(runAutoBackupIfDue, 60 * 60_000);
    return () => clearInterval(timer);
  }, []);

  // First copy as soon as a new vault exists (the check on mount ran before it did).
  useEffect(() => {
    if (state === "unlocked") runAutoBackupIfDue();
  }, [state]);

  if (state === "unlocked") {
    return (
      <>
        {children}
        {Platform.OS === "web" && <AutoLock />}
      </>
    );
  }
  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.card}>
        {state === "loading" && <ActivityIndicator size="large" color={colors.primary} />}
        {state === "unsupported" && <Text style={styles.text}>{t("vault.notSupported")}</Text>}
        {state === "setup" && (
          <SetupForm
            onCreated={(code) => {
              setRecoveryCode(code);
              setState("recovery-code");
            }}
          />
        )}
        {state === "recovery-code" && <RecoveryCodeNotice code={recoveryCode} onDone={() => setState("unlocked")} />}
        {state === "locked" && <UnlockForm onUnlocked={() => setState("unlocked")} />}
      </View>
    </ScrollView>
  );
}

// ---------- shared bits ----------

function Logo() {
  return (
    <View style={styles.logo}>
      <Text style={styles.logoText}>C</Text>
    </View>
  );
}

interface PasswordFieldProps {
  label: string;
  value: string;
  onChange: (v: string) => void;
  /** Pressing Enter runs this (the form's main action). */
  onSubmit?: () => void;
  /** New passwords must not be autofilled with a saved one, or the vault ends up with a password the user never chose. */
  isNew?: boolean;
  testID?: string;
}

function PasswordField({ label, value, onChange, onSubmit, isNew, testID }: PasswordFieldProps) {
  return (
    <>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        style={styles.input}
        value={value}
        onChangeText={onChange}
        secureTextEntry
        autoComplete={isNew ? "new-password" : "current-password"}
        onSubmitEditing={onSubmit}
        placeholder="••••••••"
        placeholderTextColor={colors.textMuted}
        testID={testID}
      />
    </>
  );
}

function PrimaryButton({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <TouchableOpacity style={[styles.primaryBtn, disabled && styles.disabled]} onPress={onPress} disabled={disabled} activeOpacity={0.85}>
      <Text style={styles.primaryText}>{label}</Text>
    </TouchableOpacity>
  );
}

function LinkButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <TouchableOpacity onPress={onPress} style={styles.linkBtn}>
      <Text style={styles.linkText}>{label}</Text>
    </TouchableOpacity>
  );
}

function validateNewPassword(pw: string, confirm: string): string | null {
  if (pw.length < MIN_PASSWORD) return t("vault.tooShort");
  if (pw !== confirm) return t("vault.mismatch");
  return null;
}

// ---------- setup ----------

function SetupForm({ onCreated }: { onCreated: (recoveryCode: string) => void }) {
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const hasData = legacyTables().length > 0;

  async function create() {
    const problem = validateNewPassword(pw, pw2);
    if (problem) return setError(problem);
    setBusy(true);
    try {
      onCreated(await createVault(pw));
    } catch (e: any) {
      setError(e?.message || String(e));
      setBusy(false);
    }
  }

  return (
    <>
      <Logo />
      <Text style={styles.title}>{t("vault.setupTitle")}</Text>
      <Text style={styles.text}>{t("vault.setupText")}</Text>
      {hasData && <Text style={styles.note}>{t("vault.migrating")}</Text>}
      <PasswordField label={t("vault.password")} value={pw} onChange={setPw} isNew testID="vault-password" />
      <PasswordField
        label={t("vault.passwordConfirm")}
        value={pw2}
        onChange={setPw2}
        onSubmit={() => !busy && create()}
        isNew
        testID="vault-password-confirm"
      />
      {error && <Text style={styles.error}>{error}</Text>}
      <PrimaryButton label={busy ? t("vault.working") : t("vault.create")} onPress={create} disabled={busy} />
      <RestoreSnapshotLink />
    </>
  );
}

function RecoveryCodeNotice({ code, onDone }: { code: string; onDone: () => void }) {
  const [saved, setSaved] = useState(false);

  function print() {
    const w = window.open("", "_blank");
    if (!w) return;
    w.document.write(
      `<title>Consientemente</title><body style="font-family:sans-serif;padding:40px"><h2>Consientemente – ${t("vault.recoveryCode")}</h2>` +
        `<p style="font-size:28px;font-family:monospace;letter-spacing:2px">${code}</p><p>${t("vault.recoveryText")}</p></body>`
    );
    w.document.close();
    w.print();
  }

  return (
    <>
      <Logo />
      <Text style={styles.title}>{t("vault.recoveryTitle")}</Text>
      <Text style={styles.text}>{t("vault.recoveryText")}</Text>
      <Text style={styles.code} selectable testID="recovery-code">
        {code}
      </Text>
      <LinkButton label={t("vault.print")} onPress={print} />
      <TouchableOpacity style={styles.checkRow} onPress={() => setSaved((v) => !v)} testID="recovery-saved">
        <View style={[styles.checkbox, saved && styles.checkboxOn]}>{saved && <Text style={styles.checkMark}>✓</Text>}</View>
        <Text style={styles.text}>{t("vault.savedIt")}</Text>
      </TouchableOpacity>
      <PrimaryButton label={t("vault.continue")} onPress={onDone} disabled={!saved} />
    </>
  );
}

// ---------- unlock & recovery ----------

type UnlockMode = "password" | "recovery" | "support";

function UnlockForm({ onUnlocked }: { onUnlocked: () => void }) {
  const [mode, setMode] = useState<UnlockMode>("password");
  const [pw, setPw] = useState("");
  const [secret, setSecret] = useState("");
  const [newPw, setNewPw] = useState("");
  const [newPw2, setNewPw2] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failures, setFailures] = useState(0);
  const [lockedUntil, setLockedUntil] = useState(0);

  function switchMode(m: UnlockMode) {
    setMode(m);
    setError(null);
    setSecret("");
  }

  // Slows down guessing: after MAX_ATTEMPTS wrong answers, wait LOCKOUT_SECONDS.
  async function attempt(run: () => Promise<boolean>, wrongMessage: string) {
    const wait = Math.ceil((lockedUntil - Date.now()) / 1000);
    if (wait > 0) return setError(t("vault.tooManyAttempts", { seconds: wait }));
    setBusy(true);
    setError(null);
    try {
      if (await run()) return onUnlocked();
      const n = failures + 1;
      setFailures(n);
      if (n >= MAX_ATTEMPTS) {
        setLockedUntil(Date.now() + LOCKOUT_SECONDS * 1000);
        setFailures(0);
      }
      setError(wrongMessage);
    } catch {
      setError(t("vault.damaged"));
    } finally {
      setBusy(false);
    }
  }

  function recoverWith(unlock: (secret: string, password: string) => Promise<boolean>, wrongMessage: string) {
    const problem = validateNewPassword(newPw, newPw2);
    if (problem) return setError(problem);
    attempt(() => unlock(secret, newPw), wrongMessage);
  }

  function downloadRequest() {
    const request = recoveryRequest();
    if (!request) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(request, null, 2)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "consientemente-recovery-request.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function unlock() {
    if (!busy && pw) attempt(() => unlockWithPassword(pw), t("vault.wrongPassword"));
  }

  const newPasswordFields = (
    <>
      <PasswordField label={t("vault.newPassword")} value={newPw} onChange={setNewPw} isNew />
      <PasswordField label={t("vault.passwordConfirm")} value={newPw2} onChange={setNewPw2} isNew />
    </>
  );

  return (
    <>
      <Logo />
      <Text style={styles.title}>{t("vault.unlockTitle")}</Text>

      {mode === "password" && (
        <>
          <Text style={styles.text}>{t("vault.unlockText")}</Text>
          <PasswordField label={t("vault.password")} value={pw} onChange={setPw} onSubmit={unlock} testID="unlock-password" />
          {error && <Text style={styles.error}>{error}</Text>}
          <PrimaryButton label={busy ? t("vault.working") : t("vault.unlock")} onPress={unlock} disabled={busy || !pw} />
          <LinkButton label={t("vault.forgot")} onPress={() => switchMode("recovery")} />
          <RestoreSnapshotLink />
        </>
      )}

      {mode === "recovery" && (
        <>
          <Text style={styles.subtitle}>{t("vault.useRecoveryCode")}</Text>
          <Text style={styles.label}>{t("vault.recoveryCode")}</Text>
          <TextInput
            style={[styles.input, styles.codeInput]}
            value={secret}
            onChangeText={setSecret}
            autoCapitalize="characters"
            placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX"
            placeholderTextColor={colors.textMuted}
          />
          {newPasswordFields}
          {error && <Text style={styles.error}>{error}</Text>}
          <PrimaryButton
            label={busy ? t("vault.working") : t("vault.setNewPassword")}
            onPress={() => recoverWith(unlockWithRecoveryCode, t("vault.wrongRecoveryCode"))}
            disabled={busy}
          />
          <LinkButton label={t("vault.askSupport")} onPress={() => switchMode("support")} />
          <LinkButton label={t("vault.backToUnlock")} onPress={() => switchMode("password")} />
        </>
      )}

      {mode === "support" && (
        <>
          <Text style={styles.subtitle}>{t("vault.askSupport")}</Text>
          {escrowAvailable() ? (
            <>
              <Text style={styles.text}>{t("vault.supportText")}</Text>
              <LinkButton label={`⬇ ${t("vault.downloadRequest")}`} onPress={downloadRequest} />
              <Text style={styles.label}>{t("vault.supportKey")}</Text>
              <TextInput
                style={[styles.input, styles.codeInput]}
                value={secret}
                onChangeText={setSecret}
                autoCapitalize="none"
                placeholderTextColor={colors.textMuted}
              />
              {newPasswordFields}
              {error && <Text style={styles.error}>{error}</Text>}
              <PrimaryButton
                label={busy ? t("vault.working") : t("vault.setNewPassword")}
                onPress={() => recoverWith(unlockWithSupportKey, t("vault.wrongSupportKey"))}
                disabled={busy}
              />
            </>
          ) : (
            <Text style={styles.text}>{t("vault.supportUnavailable")}</Text>
          )}
          <LinkButton label={t("vault.backToUnlock")} onPress={() => switchMode("password")} />
        </>
      )}
    </>
  );
}

/**
 * Restores an automatic backup (`.vault-backup`) without unlocking first: it is still encrypted, so
 * after the reload it opens with the password used when it was taken, or the recovery code.
 */
function RestoreSnapshotLink() {
  const [error, setError] = useState<string | null>(null);

  async function restore() {
    setError(null);
    const fileText = await pickBackupFile();
    if (!fileText) return;
    if (vaultExists() && !(await askConfirm(t("autoBackup.restore"), t("autoBackup.restoreConfirm"), t("common.confirm"), t("common.cancel")))) {
      return;
    }
    try {
      await restoreSnapshot(fileText);
      window.location.reload();
    } catch (e: any) {
      setError(e?.message === "NOT_A_SNAPSHOT" ? t("autoBackup.notASnapshot") : e?.message || String(e));
    }
  }

  return (
    <>
      {error && <Text style={styles.error}>{error}</Text>}
      <LinkButton label={t("autoBackup.restoreLink")} onPress={restore} />
    </>
  );
}

// ---------- auto-lock ----------

/** Locks (reloads) after the configured minutes without mouse, keyboard, touch or scroll input. */
function AutoLock() {
  const minutes = useSettingsStore((s) => s.autoLockMinutes);
  const lastActivity = useRef(Date.now());

  useEffect(() => {
    const touch = () => {
      lastActivity.current = Date.now();
    };
    const events = ["mousemove", "mousedown", "keydown", "touchstart", "scroll", "wheel"];
    events.forEach((e) => window.addEventListener(e, touch, { passive: true, capture: true }));
    const timer = setInterval(() => {
      if (Date.now() - lastActivity.current >= minutes * 60_000) lockNow();
    }, 5_000);
    return () => {
      events.forEach((e) => window.removeEventListener(e, touch, { capture: true }));
      clearInterval(timer);
    };
  }, [minutes]);

  return null;
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { flexGrow: 1, justifyContent: "center", padding: radius.lg },
  card: {
    width: "100%",
    maxWidth: 460,
    alignSelf: "center",
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: radius.xl,
    ...cardShadow,
  },
  logo: {
    width: 64, height: 64, borderRadius: 32, backgroundColor: colors.primary, alignSelf: "center",
    justifyContent: "center", alignItems: "center", marginBottom: radius.md,
  },
  logoText: { color: colors.white, fontSize: 30, fontWeight: "800" },
  title: { fontSize: 20, fontWeight: "700", color: colors.text, textAlign: "center", marginBottom: 8 },
  subtitle: { fontSize: 16, fontWeight: "700", color: colors.text, marginTop: 4, marginBottom: 4 },
  text: { fontSize: 14, color: colors.textSecondary, lineHeight: 20, flexShrink: 1 },
  note: { fontSize: 13, color: colors.infoText, backgroundColor: colors.infoLight, borderRadius: radius.sm, padding: 8, marginTop: 8 },
  label: { fontSize: 13, fontWeight: "600", color: colors.textSecondary, marginTop: 12, marginBottom: 4 },
  input: {
    backgroundColor: colors.surfaceSoft, borderRadius: radius.sm, paddingHorizontal: 14, paddingVertical: 12,
    fontSize: 15, borderWidth: 1, borderColor: colors.border, color: colors.text,
  },
  codeInput: { fontFamily: Platform.OS === "web" ? "monospace" : undefined, letterSpacing: 1 },
  code: {
    fontSize: 22, fontWeight: "700", letterSpacing: 2, textAlign: "center", color: colors.text, marginVertical: 16,
    paddingVertical: 14, backgroundColor: colors.warningLight, borderRadius: radius.sm,
    fontFamily: Platform.OS === "web" ? "monospace" : undefined,
  },
  error: { color: colors.dangerText, fontSize: 13, fontWeight: "600", marginTop: 10 },
  primaryBtn: { backgroundColor: colors.primary, borderRadius: radius.md, paddingVertical: 14, alignItems: "center", marginTop: 16 },
  primaryText: { color: colors.white, fontSize: 15, fontWeight: "700" },
  disabled: { opacity: 0.55 },
  linkBtn: { alignSelf: "center", paddingVertical: 10 },
  linkText: { color: colors.primaryDark, fontSize: 14, fontWeight: "600" },
  checkRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 8 },
  checkbox: { width: 22, height: 22, borderRadius: 4, borderWidth: 2, borderColor: colors.primary, alignItems: "center", justifyContent: "center" },
  checkboxOn: { backgroundColor: colors.primary },
  checkMark: { color: colors.white, fontWeight: "800", fontSize: 14, lineHeight: 16 },
});
