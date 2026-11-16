import React, { useEffect, useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { t } from "../i18n";
import { colors, radius, cardShadow } from "../theme";
import { askConfirm, showAlert } from "../utils/alert";
import { backupNow, restoreSnapshot } from "../utils/autoBackup";
import { BackupFolderInfo, getDesktop } from "../utils/desktop";
import { toDateKey } from "../utils/date";

/** Settings section for the desktop app's automatic backups (daily snapshots in a folder). */
export function AutoBackupSection() {
  const desktop = getDesktop();
  const [info, setInfo] = useState<BackupFolderInfo | null>(null);
  const [busy, setBusy] = useState(false);
  const [showList, setShowList] = useState(false);

  async function refresh() {
    if (desktop) setInfo(await desktop.backups.info());
  }

  useEffect(() => {
    refresh();
  }, []);

  if (!desktop) return null;

  async function handleBackupNow() {
    setBusy(true);
    try {
      const name = await backupNow();
      await refresh();
      showAlert(t("autoBackup.title"), t("autoBackup.done", { file: name }));
    } catch (e: any) {
      showAlert(t("common.error"), e?.message || String(e));
    } finally {
      setBusy(false);
    }
  }

  async function handleChooseFolder() {
    const next = await desktop!.backups.chooseFolder();
    if (!next) return;
    setInfo(next);
    // Put a copy in the new folder right away.
    await handleBackupNow();
  }

  async function handleRestore(name: string) {
    if (!(await askConfirm(t("autoBackup.restore"), t("autoBackup.restoreConfirm"), t("common.confirm"), t("common.cancel")))) return;
    setBusy(true);
    try {
      await restoreSnapshot(await desktop!.backups.read(name));
      window.location.reload();
    } catch (e: any) {
      setBusy(false);
      showAlert(t("common.error"), e?.message === "NOT_A_SNAPSHOT" ? t("autoBackup.notASnapshot") : e?.message || String(e));
    }
  }

  const files = info?.files ?? [];
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{t("autoBackup.title")}</Text>
      <Text style={styles.muted}>{t("autoBackup.explain")}</Text>
      <Text style={styles.label}>{t("autoBackup.folder")}</Text>
      <Text style={styles.path} selectable>{info?.folder ?? "…"}</Text>
      <Text style={styles.muted}>{t("autoBackup.folderHint")}</Text>
      <Text style={[styles.text, { marginTop: 8 }]}>
        {files[0] ? t("autoBackup.latest", { date: new Date(files[0].modifiedAt).toLocaleString() }) : t("autoBackup.none")}
      </Text>

      <View style={styles.row}>
        <TouchableOpacity style={[styles.btn, styles.btnPrimary]} onPress={handleBackupNow} disabled={busy}>
          <Text style={[styles.btnText, styles.btnTextPrimary]}>{busy ? t("backup.working") : t("autoBackup.now")}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.btn} onPress={() => desktop.backups.openFolder()}>
          <Text style={styles.btnText}>{t("autoBackup.openFolder")}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.btn} onPress={handleChooseFolder} disabled={busy}>
          <Text style={styles.btnText}>{t("autoBackup.chooseFolder")}</Text>
        </TouchableOpacity>
      </View>

      <TouchableOpacity onPress={() => setShowList((v) => !v)} style={{ marginTop: 12 }}>
        <Text style={styles.link}>{t("autoBackup.restore")} {showList ? "▲" : "▼"}</Text>
      </TouchableOpacity>
      {showList &&
        (files.length === 0 ? (
          <Text style={styles.muted}>{t("autoBackup.none")}</Text>
        ) : (
          <>
            <Text style={styles.muted}>{t("autoBackup.restoreHint")}</Text>
            {files.map((f) => (
              <View key={f.name} style={styles.fileRow}>
                <Text style={[styles.text, { flex: 1 }]}>
                  {new Date(f.modifiedAt).toLocaleString()}
                  {f.name.includes("before-restore") ? ` · ${t("autoBackup.beforeRestore")}` : ""}
                  {toDateKey(new Date(f.modifiedAt)) === toDateKey(new Date()) ? ` · ${t("autoBackup.today")}` : ""}
                </Text>
                <TouchableOpacity onPress={() => handleRestore(f.name)} disabled={busy}>
                  <Text style={styles.link}>{t("autoBackup.restoreThis")}</Text>
                </TouchableOpacity>
              </View>
            ))}
          </>
        ))}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { backgroundColor: colors.surface, margin: radius.md, borderRadius: radius.md, padding: radius.lg, ...cardShadow },
  sectionTitle: { fontSize: 16, fontWeight: "700", color: colors.text, marginBottom: radius.md },
  muted: { fontSize: 13, color: colors.textSecondary, marginBottom: 4 },
  text: { fontSize: 14, color: colors.text },
  label: { fontSize: 12, color: colors.textSecondary, marginTop: 8, marginBottom: 4, fontWeight: "600" },
  path: {
    fontSize: 13, color: colors.text, backgroundColor: colors.surfaceSoft, borderRadius: radius.sm,
    borderWidth: 1, borderColor: colors.border, padding: 8, marginBottom: 4,
  },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 },
  btn: { flexGrow: 1, paddingVertical: 10, paddingHorizontal: 12, borderRadius: radius.sm, backgroundColor: colors.surfaceMuted, alignItems: "center" },
  btnPrimary: { backgroundColor: colors.primary },
  btnText: { fontSize: 14, fontWeight: "600", color: colors.textSecondary },
  btnTextPrimary: { color: colors.white },
  link: { color: colors.primaryDark, fontSize: 14, fontWeight: "600" },
  fileRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.border },
});
