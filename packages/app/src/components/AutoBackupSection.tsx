import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet } from "react-native";
import { t } from "../i18n";
import { colors, radius, type } from "../theme";
import { askConfirm } from "../utils/alert";
import { attempt, errorMessage } from "../utils/errors";
import { backupNow, restoreSnapshot } from "../utils/autoBackup";
import { BackupFolderInfo, getDesktop } from "../utils/desktop";
import { formatDate, formatTime, toDateKey } from "../utils/date";
import { Button } from "./ui/Button";
import { toast } from "./ui/Toast";

const stamp = (iso: string) => `${formatDate(new Date(iso))}, ${formatTime(new Date(iso))}`;

/** Settings section for the desktop app's automatic backups (daily snapshots in a folder). */
export function AutoBackupSection() {
  const desktop = getDesktop();
  const [info, setInfo] = useState<BackupFolderInfo | null>(null);
  const [showList, setShowList] = useState(false);

  async function refresh() {
    if (desktop) await attempt(async () => setInfo(await desktop.backups.info()));
  }

  useEffect(() => {
    refresh();
  }, []);

  if (!desktop) return null;

  async function handleBackupNow() {
    const name = await attempt(() => backupNow());
    if (!name) return;
    await refresh();
    toast(t("autoBackup.done", { file: name }));
  }

  async function handleChooseFolder() {
    const next = await attempt(() => desktop!.backups.chooseFolder());
    if (!next) return;
    setInfo(next);
    // Put a copy in the new folder right away.
    await handleBackupNow();
  }

  async function handleRestore(name: string) {
    if (!(await askConfirm(t("autoBackup.restore"), t("autoBackup.restoreConfirm"), t("autoBackup.restoreThis"), t("common.cancel"), true))) return;
    try {
      await restoreSnapshot(await desktop!.backups.read(name));
      window.location.reload();
    } catch (e: any) {
      toast(e?.message === "NOT_A_SNAPSHOT" ? t("autoBackup.notASnapshot") : errorMessage(e), { kind: "error" });
    }
  }

  const files = info?.files ?? [];
  return (
    <View style={styles.section}>
      <View>
        <Text style={styles.title}>{t("autoBackup.title")}</Text>
        <Text style={styles.muted}>{t("autoBackup.explain")}</Text>
      </View>
      <View style={styles.folder}>
        <Text style={styles.label}>{t("autoBackup.folder")}</Text>
        <Text style={styles.path} selectable>{info?.folder ?? "…"}</Text>
        <Text style={styles.muted}>{t("autoBackup.folderHint")}</Text>
      </View>
      <Text style={styles.text}>{files[0] ? t("autoBackup.latest", { date: stamp(files[0].modifiedAt) }) : t("autoBackup.none")}</Text>

      <View style={styles.row}>
        <Button icon="save" label={t("autoBackup.now")} onPress={handleBackupNow} />
        <Button variant="secondary" icon="folder" label={t("autoBackup.openFolder")} onPress={() => desktop.backups.openFolder()} />
        <Button variant="secondary" label={t("autoBackup.chooseFolder")} onPress={handleChooseFolder} />
      </View>

      <Button variant="ghost" icon={showList ? "chevron-up" : "chevron-down"} label={t("autoBackup.restore")} onPress={() => setShowList((v) => !v)} style={styles.start} />
      {showList &&
        (files.length === 0 ? (
          <Text style={styles.muted}>{t("autoBackup.none")}</Text>
        ) : (
          <>
            <Text style={styles.muted}>{t("autoBackup.restoreHint")}</Text>
            <View style={styles.list}>
              {files.map((f, i) => (
                <View key={f.name} style={[styles.fileRow, i > 0 && styles.divider]}>
                  <Text style={[styles.text, styles.flex]}>
                    {stamp(f.modifiedAt)}
                    {f.name.includes("before-restore") ? ` · ${t("autoBackup.beforeRestore")}` : ""}
                    {toDateKey(new Date(f.modifiedAt)) === toDateKey(new Date()) ? ` · ${t("autoBackup.today")}` : ""}
                  </Text>
                  <Button size="sm" variant="ghost" icon="rotate-ccw" label={t("autoBackup.restoreThis")} onPress={() => handleRestore(f.name)} />
                </View>
              ))}
            </View>
          </>
        ))}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 12, paddingBottom: 20, borderBottomWidth: 1, borderBottomColor: colors.border },
  title: { ...type.heading, color: colors.text },
  flex: { flex: 1 },
  folder: { gap: 4 },
  label: { fontSize: 13, fontWeight: "500", color: colors.textSecondary },
  path: { fontSize: 13, color: colors.text, fontFamily: "monospace", backgroundColor: colors.surfaceMuted, padding: 8, borderRadius: radius.sm },
  muted: { fontSize: 13, color: colors.textSecondary, marginTop: 4, lineHeight: 19 },
  text: { fontSize: 14, color: colors.text },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  start: { alignSelf: "flex-start", marginLeft: -10 },
  list: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border },
  fileRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 6, paddingLeft: 16, paddingRight: 8 },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
});
