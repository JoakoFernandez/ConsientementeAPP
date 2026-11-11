import React, { useEffect, useState } from "react";
import { Modal, View, Text, TextInput, TouchableOpacity, StyleSheet, KeyboardAvoidingView, Platform, ScrollView } from "react-native";
import { ClinicalNote, NoteTemplate } from "@consientemente/core";
import { t } from "../i18n";
import { askConfirm, showAlert } from "../utils/alert";
import { formatDate } from "../utils/date";
import { useClinicalNoteStore } from "../stores/clinicalNoteStore";
import { colors, radius, cardShadow } from "../theme";

const TEMPLATES = [NoteTemplate.FREE, NoteTemplate.FIRST_INTERVIEW, NoteTemplate.PROGRESS_SOAP, NoteTemplate.CLOSING];

interface NoteEditorModalProps {
  visible: boolean;
  patientId: string;
  patientName: string;
  /** Existing note to edit; otherwise a new one is created. */
  note?: ClinicalNote | null;
  sessionId?: string | null;
  date: Date;
  onClose: () => void;
  onSaved?: () => void;
}

function templateBody(template: NoteTemplate): string {
  return template === NoteTemplate.FREE ? "" : t(`notes.body${template}`);
}

export function NoteEditorModal({ visible, patientId, patientName, note, sessionId, date, onClose, onSaved }: NoteEditorModalProps) {
  const { save, remove } = useClinicalNoteStore();
  const [template, setTemplate] = useState(NoteTemplate.PROGRESS_SOAP);
  const [content, setContent] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setTemplate(note?.template ?? NoteTemplate.PROGRESS_SOAP);
    setContent(note?.content ?? templateBody(NoteTemplate.PROGRESS_SOAP));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  async function chooseTemplate(next: NoteTemplate) {
    const untouched = content.trim() === "" || content === templateBody(template);
    if (!untouched && !(await askConfirm(t("notes.template"), t("notes.replaceTemplate"), t("common.confirm"), t("common.cancel")))) return;
    setTemplate(next);
    setContent(templateBody(next));
  }

  async function handleSave() {
    // A template with only its headings counts as empty.
    if (!content.trim() || content === templateBody(template)) return showAlert(t("common.error"), t("notes.empty"));
    setSaving(true);
    try {
      await save({ id: note?.id, patientId, sessionId: note?.sessionId ?? sessionId ?? null, date: note?.date ?? date, template, content });
      onSaved?.();
      onClose();
    } catch (e: any) {
      showAlert(t("common.error"), e?.message || String(e));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!note || !(await askConfirm(t("common.delete"), t("notes.deleteConfirm"), t("common.delete"), t("common.cancel")))) return;
    await remove(note.id);
    onSaved?.();
    onClose();
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.overlay}>
        <View style={styles.card}>
          <ScrollView>
            <Text style={styles.title}>{note ? t("notes.edit") : t("notes.new")}</Text>
            <Text style={styles.subtitle}>
              {patientName} · {formatDate(note?.date ?? date)}
            </Text>
            <Text style={styles.label}>{t("notes.template")}</Text>
            <View style={styles.chipRow}>
              {TEMPLATES.map((tpl) => (
                <TouchableOpacity key={tpl} style={[styles.chip, template === tpl && styles.chipActive]} onPress={() => chooseTemplate(tpl)}>
                  <Text style={[styles.chipText, template === tpl && styles.chipTextActive]}>{t(`notes.template${tpl}`)}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <TextInput
              style={styles.editor}
              value={content}
              onChangeText={setContent}
              multiline
              placeholder={t("notes.placeholder")}
              placeholderTextColor={colors.textMuted}
              testID="note-editor"
            />
            <View style={styles.btnRow}>
              {note && (
                <TouchableOpacity style={[styles.btn, styles.deleteBtn]} onPress={handleDelete}>
                  <Text style={styles.deleteText}>{t("common.delete")}</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity style={[styles.btn, styles.cancelBtn]} onPress={onClose}>
                <Text style={styles.cancelText}>{t("common.cancel")}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.btn, styles.saveBtn, saving && { opacity: 0.6 }]} onPress={handleSave} disabled={saving}>
                <Text style={styles.saveText}>{t("common.save")}</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: "rgba(62,54,46,0.45)", justifyContent: "center", padding: radius.lg },
  card: {
    backgroundColor: colors.surface, borderRadius: radius.lg, padding: radius.lg, maxHeight: "92%",
    width: "100%", maxWidth: 720, alignSelf: "center", ...cardShadow,
  },
  title: { fontSize: 18, fontWeight: "700", color: colors.text },
  subtitle: { fontSize: 13, color: colors.textSecondary, marginTop: 2, marginBottom: 8 },
  label: { fontSize: 13, fontWeight: "600", color: colors.textSecondary, marginBottom: 6, marginTop: 6 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: 10 },
  chip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.sm, backgroundColor: colors.surfaceMuted },
  chipActive: { backgroundColor: colors.primary },
  chipText: { fontSize: 13, color: colors.textSecondary, fontWeight: "600" },
  chipTextActive: { color: colors.white },
  editor: {
    minHeight: 280, backgroundColor: colors.surfaceSoft, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border,
    padding: 12, fontSize: 15, lineHeight: 22, color: colors.text, textAlignVertical: "top",
  },
  btnRow: { flexDirection: "row", gap: 10, marginTop: 14 },
  btn: { flex: 1, paddingVertical: 12, borderRadius: radius.md, alignItems: "center" },
  deleteBtn: { backgroundColor: colors.dangerLight },
  deleteText: { color: colors.dangerText, fontWeight: "700" },
  cancelBtn: { backgroundColor: colors.surfaceMuted },
  cancelText: { color: colors.textSecondary, fontWeight: "600" },
  saveBtn: { backgroundColor: colors.primary },
  saveText: { color: colors.white, fontWeight: "700" },
});
