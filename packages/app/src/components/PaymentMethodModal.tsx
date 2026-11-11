import React from "react";
import { Modal, View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { PaymentMethod } from "@consientemente/core";
import { t } from "../i18n";
import { colors, radius, cardShadow } from "../theme";

export const PAYMENT_METHODS = [PaymentMethod.CASH, PaymentMethod.TRANSFER, PaymentMethod.CARD, PaymentMethod.QR, PaymentMethod.OTHER];

interface PaymentMethodModalProps {
  visible: boolean;
  onSelect: (method: PaymentMethod) => void;
  onClose: () => void;
}

/** Asked when a pending payment is marked as paid. */
export function PaymentMethodModal({ visible, onSelect, onClose }: PaymentMethodModalProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <Text style={styles.title}>{t("payment.chooseMethod")}</Text>
          {PAYMENT_METHODS.map((m) => (
            <TouchableOpacity key={m} style={styles.option} onPress={() => onSelect(m)}>
              <Text style={styles.optionText}>{t(`payment.method${m}`)}</Text>
            </TouchableOpacity>
          ))}
          <TouchableOpacity style={styles.cancel} onPress={onClose}>
            <Text style={styles.cancelText}>{t("common.cancel")}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: "rgba(62,54,46,0.45)", justifyContent: "center", padding: radius.lg },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: radius.lg, width: "100%", maxWidth: 380, alignSelf: "center", ...cardShadow },
  title: { fontSize: 17, fontWeight: "700", color: colors.text, marginBottom: radius.md },
  option: { paddingVertical: 12, paddingHorizontal: 14, borderRadius: radius.sm, backgroundColor: colors.surfaceMuted, marginBottom: 6 },
  optionText: { fontSize: 15, color: colors.text, fontWeight: "600" },
  cancel: { alignItems: "center", paddingVertical: 10, marginTop: 4 },
  cancelText: { color: colors.textSecondary, fontWeight: "600" },
});
