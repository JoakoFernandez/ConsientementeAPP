import React, { useEffect, useState } from "react";
import { View, TextInput, StyleSheet } from "react-native";
import { ClinicalNote, NoteTemplate } from "@consientemente/core";
import { t } from "../i18n";
import { askConfirm } from "../utils/alert";
import { attempt } from "../utils/errors";
import { toast } from "./ui/Toast";
import { formatDate } from "../utils/date";
import { useClinicalNoteStore } from "../stores/clinicalNoteStore";
import { colors } from "../theme";
import { ModalCard } from "./ui/ModalCard";
import { FieldLabel, inputStyle } from "./ui/Field";
import { Button } from "./ui/Button";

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
  const initial = note?.content ?? templateBody(note?.template ?? NoteTemplate.PROGRESS_SOAP);

  useEffect(() => {
    if (!visible) return;
    setTemplate(note?.template ?? NoteTemplate.PROGRESS_SOAP);
    setContent(initial);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  async function chooseTemplate(next: NoteTemplate) {
    const untouched = content.trim() === "" || content === templateBody(template);
    if (!untouched && !(await askConfirm(t("notes.template"), t("notes.replaceTemplate")))) return;
    setTemplate(next);
    setContent(templateBody(next));
  }

  // Closing must not throw away a note that was being written.
  async function requestClose() {
    if (content !== initial && content.trim() !== "" && !(await askConfirm(t("notes.discardTitle"), t("notes.discardConfirm"), t("notes.discard"), t("notes.keepEditing"), true))) return;
    onClose();
  }

  async function handleSave() {
    // A template with only its headings counts as empty.
    if (!content.trim() || content === templateBody(template)) return toast(t("notes.empty"), { kind: "error" });
    const saved = await attempt(
      () => save({ id: note?.id, patientId, sessionId: note?.sessionId ?? sessionId ?? null, date: note?.date ?? date, template, content }),
      t("feedback.noteSaved")
    );
    if (saved === undefined) return;
    onSaved?.();
    onClose();
  }

  async function handleDelete() {
    if (!note || !(await askConfirm(t("common.delete"), t("notes.deleteConfirm"), t("common.delete"), t("common.cancel"), true))) return;
    await attempt(() => remove(note.id), t("feedback.noteDeleted"));
    onSaved?.();
    onClose();
  }

  return (
    <ModalCard
      visible={visible}
      width={640}
      title={note ? t("notes.edit") : t("notes.new")}
      subtitle={`${patientName} · ${formatDate(note?.date ?? date)}`}
      onClose={requestClose}
      footer={
        <>
          {note && <Button variant="ghost" icon="trash-2" label={t("common.delete")} onPress={handleDelete} style={styles.delete} />}
          <Button variant="secondary" label={t("common.cancel")} onPress={requestClose} />
          <Button label={t("common.save")} onPress={handleSave} testID="note-save" />
        </>
      }
    >
      <View style={styles.group}>
        <FieldLabel>{t("notes.template")}</FieldLabel>
        <View style={styles.chips}>
          {TEMPLATES.map((tpl) => (
            <Button key={tpl} size="sm" variant={template === tpl ? "primary" : "secondary"} label={t(`notes.template${tpl}`)} onPress={() => chooseTemplate(tpl)} />
          ))}
        </View>
      </View>
      <TextInput
        style={[inputStyle, styles.editor]}
        value={content}
        onChangeText={setContent}
        multiline
        placeholder={t("notes.placeholder")}
        placeholderTextColor={colors.textMuted}
        accessibilityLabel={t("notes.placeholder")}
        testID="note-editor"
      />
    </ModalCard>
  );
}

const styles = StyleSheet.create({
  group: { gap: 6 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  editor: { minHeight: 280, textAlignVertical: "top", lineHeight: 22 },
  delete: { marginRight: "auto" },
});
