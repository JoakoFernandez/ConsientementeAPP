import React from "react";
import { Modal, Pressable, ScrollView, Text, View, StyleSheet } from "react-native";
import { colors, radius, floatingShadow, type } from "../../theme";
import { Icon } from "./Icon";
import { t } from "../../i18n";

interface ModalCardProps {
  visible: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  /** Buttons row, aligned right. */
  footer?: React.ReactNode;
  width?: number;
}

/** Centered dialog with title, scrollable body and a footer of actions. */
export function ModalCard({ visible, title, subtitle, onClose, children, footer, width = 460 }: ModalCardProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={[styles.card, { maxWidth: width }]} accessibilityViewIsModal>
          <View style={styles.header}>
            <View style={styles.flex}>
              <Text style={styles.title}>{title}</Text>
              {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
            </View>
            <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel={t("common.close")} style={({ hovered }: any) => [styles.close, hovered && styles.closeHover]}>
              <Icon name="x" size={18} />
            </Pressable>
          </View>
          <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
          {footer ? <View style={styles.footer}>{footer}</View> : null}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: colors.overlay, justifyContent: "center", alignItems: "center", padding: 16 },
  card: {
    width: "100%", maxHeight: "92%", backgroundColor: colors.surface, borderRadius: radius.xl,
    borderWidth: 1, borderColor: colors.border, ...floatingShadow,
  },
  header: { flexDirection: "row", alignItems: "flex-start", gap: 12, paddingHorizontal: 20, paddingTop: 18, paddingBottom: 8 },
  flex: { flex: 1 },
  title: { ...type.title, color: colors.text },
  subtitle: { fontSize: 14, color: colors.textSecondary, marginTop: 2 },
  close: { padding: 4, borderRadius: radius.sm },
  closeHover: { backgroundColor: colors.surfaceMuted },
  body: { flexGrow: 0 },
  bodyContent: { paddingHorizontal: 20, paddingBottom: 12, gap: 12 },
  footer: {
    flexDirection: "row", justifyContent: "flex-end", gap: 8, paddingHorizontal: 20, paddingVertical: 14,
    borderTopWidth: 1, borderTopColor: colors.border,
  },
});
