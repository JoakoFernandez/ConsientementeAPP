import React, { useCallback, useState } from "react";
import { View, Text, FlatList, StyleSheet } from "react-native";
import { useFocusEffect } from "expo-router";
import { InvoiceStatus, Payment, PaymentMethod, PaymentStatus, collectedBetween } from "@consientemente/core";
import { usePaymentStore } from "../../../src/stores/paymentStore";
import { usePatientStore } from "../../../src/stores/patientStore";
import { useClinicStore } from "../../../src/stores/clinicStore";
import { PaymentMethodModal } from "../../../src/components/PaymentMethodModal";
import { NewPaymentModal, NewPaymentInput } from "../../../src/components/NewPaymentModal";
import { openReceipt } from "../../../src/utils/receipt";
import { formatCurrency, getPaymentMethodLabel, getStatusLabel, getInvoiceLabel } from "../../../src/utils/formatters";
import { formatDate, getDayRange, getWeekRange, getMonthRange } from "../../../src/utils/date";
import { attempt } from "../../../src/utils/errors";
import { t } from "../../../src/i18n";
import { colors, radius } from "../../../src/theme";
import { Button } from "../../../src/components/ui/Button";
import { Segmented } from "../../../src/components/ui/Segmented";
import { Badge, statusTone } from "../../../src/components/ui/Badge";
import { Spinner } from "../../../src/components/ui/Spinner";

type Period = "daily" | "weekly" | "monthly";

function rangeOf(period: Period) {
  const now = new Date();
  return period === "daily" ? getDayRange(now) : period === "weekly" ? getWeekRange(now) : getMonthRange(now);
}

export default function Payments() {
  const { payments, loading, loadForPeriod, register, markPaid, setInvoiceStatus, issueReceipt } = usePaymentStore();
  const profile = useClinicStore((s) => s.profile);
  const { patients, load: loadPatients } = usePatientStore();
  const [period, setPeriod] = useState<Period>("daily");
  const [showNew, setShowNew] = useState(false);
  const [paying, setPaying] = useState<Payment | null>(null);
  const range = rangeOf(period);

  // Reload on focus: the payment store is shared with other screens (dashboard, patient detail).
  useFocusEffect(
    useCallback(() => {
      reload();
      loadPatients();
    }, [period])
  );

  const reload = () => loadForPeriod(range.from, range.to);
  const nameOf = (id: string) => patients.find((p) => p.id === id)?.name ?? t("common.unknown");

  // Same rule as the reports: money counts on the day it was received.
  const collected = collectedBetween(payments, range.from, range.to);
  const pending = payments.filter((p) => p.status !== PaymentStatus.PAID).reduce((s, p) => s + p.amount, 0);
  const sorted = [...payments].sort((a, b) => +new Date(b.paidAt ?? b.date) - +new Date(a.paidAt ?? a.date));

  async function handleMethodChosen(method: PaymentMethod) {
    if (!paying) return;
    await attempt(() => markPaid(paying.id, method), t("feedback.paymentMarked", { amount: formatCurrency(paying.amount) }));
    setPaying(null);
    reload();
  }

  async function handleReceipt(id: string) {
    const issued = await attempt(() => issueReceipt(id));
    if (issued) openReceipt(issued, patients.find((p) => p.id === issued.patientId) ?? null, profile);
  }

  async function handleNewPayment(input: NewPaymentInput) {
    const saved = await attempt(
      () => register({ ...input, date: new Date() }),
      input.status === PaymentStatus.PAID ? t("feedback.paymentMarked", { amount: formatCurrency(input.amount) }) : t("feedback.chargeAdded")
    );
    if (!saved) return false;
    reload();
    return true;
  }

  function toggleInvoice(p: Payment) {
    const next = p.invoiceStatus === InvoiceStatus.ISSUED ? InvoiceStatus.PENDING : InvoiceStatus.ISSUED;
    attempt(
      () => setInvoiceStatus(p.id, next),
      next === InvoiceStatus.ISSUED ? t("feedback.invoiceIssued") : t("feedback.invoicePending"),
      () => attempt(() => setInvoiceStatus(p.id, p.invoiceStatus))
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.content}>
        <View style={styles.toolbar}>
          <Segmented
            value={period}
            onChange={setPeriod}
            options={[
              { value: "daily", label: t("calendar.today") },
              { value: "weekly", label: t("payment.thisWeek") },
              { value: "monthly", label: t("payment.thisMonth") },
            ]}
          />
          <Button icon="plus" label={t("payment.new")} onPress={() => setShowNew(true)} testID="new-payment" />
        </View>

        <View style={styles.summary}>
          <View style={styles.figure}>
            <Text style={styles.figureLabel}>{t("payment.collected")}</Text>
            <Text style={styles.figureValue}>{formatCurrency(collected)}</Text>
          </View>
          <View style={styles.figure}>
            <Text style={styles.figureLabel}>{t("payment.pendingInPeriod")}</Text>
            <Text style={[styles.figureValue, pending > 0 && { color: colors.dangerText }]}>{formatCurrency(pending)}</Text>
          </View>
        </View>

        {loading && payments.length === 0 ? (
          <View style={styles.empty}><Spinner size="large" /></View>
        ) : sorted.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyText}>{t("payment.noPayments")}</Text>
          </View>
        ) : (
          <FlatList
            style={styles.list}
            data={sorted}
            keyExtractor={(p) => p.id}
            renderItem={({ item, index }) => {
              const paid = item.status === PaymentStatus.PAID;
              return (
                <View style={[styles.row, index > 0 && styles.divider]}>
                  <View style={styles.flex}>
                    <View style={styles.titleLine}>
                      <Text style={styles.name} numberOfLines={1}>{nameOf(item.patientId)}</Text>
                      <Text style={styles.amount}>{formatCurrency(item.amount)}</Text>
                    </View>
                    <Text style={styles.meta}>
                      {formatDate(new Date(paid && item.paidAt ? item.paidAt : item.date))}
                      {paid && item.method ? ` · ${getPaymentMethodLabel(item.method)}` : ""}
                      {item.receiptNumber ? ` · ${t("receipt.number")} ${String(item.receiptNumber).padStart(6, "0")}` : ""}
                    </Text>
                    <View style={styles.actions}>
                      <Badge tone={statusTone(item.status)} label={getStatusLabel(item.status)} />
                      {paid && (
                        <Button
                          size="sm"
                          variant="ghost"
                          icon={item.invoiceStatus === InvoiceStatus.ISSUED ? "check-square" : "square"}
                          label={getInvoiceLabel(item.invoiceStatus)}
                          onPress={() => toggleInvoice(item)}
                          accessibilityLabel={item.invoiceStatus === InvoiceStatus.ISSUED ? t("payment.markInvoicePending") : t("payment.markInvoiceIssued")}
                        />
                      )}
                      {paid ? (
                        <Button size="sm" variant="ghost" icon="file-text" label={t("payment.receipt")} onPress={() => handleReceipt(item.id)} />
                      ) : (
                        <Button size="sm" variant="secondary" icon="check" label={t("payment.markPaid")} onPress={() => setPaying(item)} />
                      )}
                    </View>
                  </View>
                </View>
              );
            }}
          />
        )}
      </View>

      <NewPaymentModal visible={showNew} patients={patients} onClose={() => setShowNew(false)} onSave={handleNewPayment} />
      <PaymentMethodModal
        visible={paying !== null}
        subtitle={paying ? `${nameOf(paying.patientId)} · ${formatCurrency(paying.amount)}` : undefined}
        onSelect={handleMethodChosen}
        onClose={() => setPaying(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { flex: 1, padding: 24, gap: 16, maxWidth: 880, width: "100%", alignSelf: "center" },
  toolbar: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" },
  summary: { flexDirection: "row", flexWrap: "wrap", borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.border },
  figure: { flexGrow: 1, flexBasis: 180, paddingVertical: 12 },
  figureLabel: { fontSize: 13, color: colors.textSecondary },
  figureValue: { fontSize: 20, fontWeight: "600", color: colors.text, marginTop: 2, fontVariant: ["tabular-nums"] },
  list: { flexGrow: 0, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border },
  row: { paddingVertical: 12, paddingHorizontal: 16 },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  flex: { flex: 1 },
  titleLine: { flexDirection: "row", justifyContent: "space-between", gap: 12 },
  name: { flex: 1, fontSize: 15, fontWeight: "500", color: colors.text },
  amount: { fontSize: 15, fontWeight: "600", color: colors.text, fontVariant: ["tabular-nums"] },
  meta: { fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  actions: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 6, marginTop: 8 },
  empty: { paddingVertical: 48, alignItems: "center" },
  emptyText: { fontSize: 14, color: colors.textSecondary },
});
