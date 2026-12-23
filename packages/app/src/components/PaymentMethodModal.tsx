import React from "react";
import { StyleSheet, View } from "react-native";
import { PaymentMethod } from "@consientemente/core";
import { t } from "../i18n";
import { ModalCard } from "./ui/ModalCard";
import { Button } from "./ui/Button";
import { IconName } from "./ui/Icon";

export const PAYMENT_METHODS = [PaymentMethod.CASH, PaymentMethod.TRANSFER, PaymentMethod.CARD, PaymentMethod.QR, PaymentMethod.OTHER];
const ICONS: Record<PaymentMethod, IconName> = {
  [PaymentMethod.CASH]: "dollar-sign",
  [PaymentMethod.TRANSFER]: "repeat",
  [PaymentMethod.CARD]: "credit-card",
  [PaymentMethod.QR]: "maximize",
  [PaymentMethod.OTHER]: "more-horizontal",
};

interface PaymentMethodModalProps {
  visible: boolean;
  /** What is being paid, e.g. "Ana Giménez · Gs. 150.000". */
  subtitle?: string;
  onSelect: (method: PaymentMethod) => Promise<unknown> | void;
  onClose: () => void;
}

/** Asked when a pending payment is marked as paid. */
export function PaymentMethodModal({ visible, subtitle, onSelect, onClose }: PaymentMethodModalProps) {
  return (
    <ModalCard visible={visible} title={t("payment.chooseMethod")} subtitle={subtitle} onClose={onClose} width={380}>
      <View style={styles.list}>
        {PAYMENT_METHODS.map((m) => (
          <Button key={m} variant="secondary" icon={ICONS[m]} label={t(`payment.method${m}`)} onPress={() => onSelect(m)} style={styles.option} />
        ))}
      </View>
    </ModalCard>
  );
}

const styles = StyleSheet.create({
  list: { gap: 6 },
  option: { alignItems: "flex-start" },
});
