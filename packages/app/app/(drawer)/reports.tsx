import React, { useCallback, useRef, useState } from "react";
import { View, Text, Pressable, StyleSheet, ScrollView, Share, Platform } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { ExportToCSV, FinancialReport, GetFinancialReport } from "@consientemente/core";
import {
  createPatientRepository,
  createPaymentRepository,
  createSessionRepository,
} from "../../src/adapters/repositoryFactory";
import { usePatientStore } from "../../src/stores/patientStore";
import { formatCurrency, getPaymentMethodLabel } from "../../src/utils/formatters";
import { formatDate, getMonthNames, getMonthRange, toDateKey } from "../../src/utils/date";
import { t } from "../../src/i18n";
import { colors, radius, type } from "../../src/theme";
import { Button } from "../../src/components/ui/Button";
import { Segmented } from "../../src/components/ui/Segmented";
import { Icon } from "../../src/components/ui/Icon";
import { Spinner } from "../../src/components/ui/Spinner";
import { toast } from "../../src/components/ui/Toast";

const paymentRepo = createPaymentRepository();
const reportUseCase = new GetFinancialReport(paymentRepo, createSessionRepository(), createPatientRepository());
const csvExporter = new ExportToCSV(paymentRepo);

type Mode = "month" | "year";

export default function Reports() {
  const router = useRouter();
  const { patients, load: loadPatients } = usePatientStore();
  const [mode, setMode] = useState<Mode>("month");
  const [anchor, setAnchor] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [report, setReport] = useState<FinancialReport | null>(null);
  const [failed, setFailed] = useState(false);
  // Only the latest period's report is shown (fast clicks on the arrows).
  const lastRequest = useRef(0);

  const range =
    mode === "month"
      ? getMonthRange(anchor)
      : { from: new Date(anchor.getFullYear(), 0, 1), to: new Date(anchor.getFullYear() + 1, 0, 1) };

  // Reload on focus so payments registered elsewhere are included.
  useFocusEffect(
    useCallback(() => {
      const request = ++lastRequest.current;
      setReport(null);
      setFailed(false);
      loadPatients();
      reportUseCase
        .execute(range.from, range.to)
        .then((r) => request === lastRequest.current && setReport(r))
        .catch((e) => {
          console.error("report:", e);
          if (request === lastRequest.current) setFailed(true);
        });
    }, [mode, anchor.getTime()])
  );

  function shift(step: number) {
    setAnchor(
      mode === "month"
        ? new Date(anchor.getFullYear(), anchor.getMonth() + step, 1)
        : new Date(anchor.getFullYear() + step, anchor.getMonth(), 1)
    );
  }

  const periodLabel = mode === "month" ? `${getMonthNames()[anchor.getMonth()]} ${anchor.getFullYear()}` : String(anchor.getFullYear());

  async function handleExport() {
    const names = Object.fromEntries(patients.map((p) => [p.id, p.name]));
    const csv = await csvExporter.execute({ from: range.from, to: range.to, patientNames: names });
    const fileName = `${t("reports.csvFileName")}-${mode === "month" ? toDateKey(range.from).slice(0, 7) : anchor.getFullYear()}.csv`;
    if (Platform.OS === "web") {
      // BOM so Excel opens the accents correctly.
      const url = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast(t("feedback.csvExported", { file: fileName }));
    } else {
      await Share.share({ message: csv, title: fileName });
    }
  }

  const owed = report?.debtors.reduce((s, d) => s + d.pending, 0) ?? 0;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.toolbar}>
        <View style={styles.periodRow}>
          <Pressable onPress={() => shift(-1)} style={({ hovered }: any) => [styles.arrow, hovered && styles.arrowHover]} accessibilityRole="button" accessibilityLabel={t("reports.previous")}>
            <Icon name="chevron-left" size={20} color={colors.text} />
          </Pressable>
          <Text style={styles.period}>{periodLabel}</Text>
          <Pressable onPress={() => shift(1)} style={({ hovered }: any) => [styles.arrow, hovered && styles.arrowHover]} accessibilityRole="button" accessibilityLabel={t("reports.next")}>
            <Icon name="chevron-right" size={20} color={colors.text} />
          </Pressable>
        </View>
        <View style={styles.toolbarRight}>
          <Segmented value={mode} onChange={setMode} options={(["month", "year"] as Mode[]).map((m) => ({ value: m, label: t(`reports.${m}`) }))} />
          <Button variant="secondary" icon="download" label={t("reports.exportCSV")} onPress={handleExport} />
        </View>
      </View>

      {failed ? (
        <Text style={styles.muted}>{t("errors.generic")}</Text>
      ) : !report ? (
        <Spinner size="large" />
      ) : (
        <>
          <View style={styles.kpiRow}>
            <Kpi label={t("reports.collected")} value={formatCurrency(report.collected)} />
            <Kpi label={t("reports.charged")} value={formatCurrency(report.charged)} />
            <Kpi label={t("reports.owedTotal")} value={formatCurrency(owed)} color={owed > 0 ? colors.dangerText : undefined} />
            <Kpi label={t("reports.noShowRate")} value={`${Math.round(report.sessions.noShowRate * 100)}%`} />
          </View>
          <Text style={styles.muted}>
            {t("reports.sessionsLine", {
              attended: report.sessions.attended,
              noShow: report.sessions.noShow,
              cancelled: report.sessions.cancelled,
            })}
          </Text>

          <Section title={t("reports.byMethod")}>
            {Object.keys(report.byMethod).length === 0 && <Text style={styles.empty}>{t("reports.nothing")}</Text>}
            {Object.entries(report.byMethod)
              .sort((a, b) => b[1] - a[1])
              .map(([method, amount], i) => (
                <Row key={method} first={i === 0} label={method === "UNSPECIFIED" ? t("reports.unspecified") : getPaymentMethodLabel(method)} value={formatCurrency(amount)} />
              ))}
          </Section>

          <Section title={t("reports.byPatient")}>
            {report.byPatient.length === 0 && <Text style={styles.empty}>{t("reports.nothing")}</Text>}
            {report.byPatient.map((p, i) => (
              <Row
                key={p.patientId}
                first={i === 0}
                label={p.name || t("common.unknown")}
                value={formatCurrency(p.collected)}
                detail={p.charged !== p.collected ? `${t("reports.charged")}: ${formatCurrency(p.charged)}` : undefined}
              />
            ))}
          </Section>

          <Section title={t("reports.debtors")}>
            {report.debtors.length === 0 && <Text style={styles.empty}>{t("reports.noDebtors")}</Text>}
            {report.debtors.map((d, i) => (
              <Pressable key={d.patientId} onPress={() => router.push(`/(drawer)/patients/${d.patientId}`)} style={({ hovered }: any) => hovered && styles.hover}>
                <Row
                  first={i === 0}
                  label={d.name || t("common.unknown")}
                  value={formatCurrency(d.pending)}
                  valueColor={colors.dangerText}
                  detail={[t("reports.since", { date: formatDate(d.oldest) }), d.overdue > 0 ? t("reports.overdueSince", { amount: formatCurrency(d.overdue) }) : ""]
                    .filter(Boolean)
                    .join(" · ")}
                />
              </Pressable>
            ))}
          </Section>

          <Section title={t("reports.taxTitle")}>
            <Row first label={t("reports.invoiced")} value={formatCurrency(report.invoiced.total)} />
            <Row label={t("reports.ivaIncluded")} value={formatCurrency(report.invoiced.iva)} />
            <Row label={t("reports.taxBase")} value={formatCurrency(report.invoiced.base)} />
            <Row label={t("reports.notInvoiced")} value={formatCurrency(report.notInvoiced)} />
            <Row label={t("reports.yearToDate")} value={formatCurrency(report.yearToDate)} />
          </Section>
          <Text style={styles.disclaimer}>{t("reports.taxDisclaimer")}</Text>
        </>
      )}
    </ScrollView>
  );
}

function Kpi({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <View style={styles.kpi}>
      <Text style={styles.kpiLabel}>{label}</Text>
      <Text style={[styles.kpiValue, color ? { color } : null]}>{value}</Text>
    </View>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <View style={styles.card}>{children}</View>
    </View>
  );
}

function Row({ label, value, detail, valueColor, first }: { label: string; value: string; detail?: string; valueColor?: string; first?: boolean }) {
  return (
    <View style={[styles.row, !first && styles.divider]}>
      <View style={{ flex: 1 }}>
        <Text style={styles.rowLabel}>{label}</Text>
        {detail ? <Text style={styles.rowDetail}>{detail}</Text> : null}
      </View>
      <Text style={[styles.rowValue, valueColor ? { color: valueColor } : null]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: 24, paddingBottom: 48, gap: 20, maxWidth: 880, width: "100%", alignSelf: "center" },
  toolbar: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 },
  toolbarRight: { flexDirection: "row", alignItems: "center", gap: 8 },
  periodRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  arrow: { padding: 6, borderRadius: radius.md },
  arrowHover: { backgroundColor: colors.surfaceMuted },
  period: { ...type.title, color: colors.text, minWidth: 150, textAlign: "center" },
  kpiRow: { flexDirection: "row", flexWrap: "wrap", borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.border },
  kpi: { flexGrow: 1, flexBasis: 160, paddingVertical: 12 },
  kpiLabel: { fontSize: 13, color: colors.textSecondary },
  kpiValue: { fontSize: 18, fontWeight: "600", color: colors.text, marginTop: 2, fontVariant: ["tabular-nums"] },
  muted: { fontSize: 13, color: colors.textSecondary, marginTop: -8 },
  section: { gap: 8 },
  sectionTitle: { ...type.heading, color: colors.text },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, paddingHorizontal: 16 },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  hover: { backgroundColor: colors.surfaceMuted },
  rowLabel: { fontSize: 15, color: colors.text },
  rowDetail: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  rowValue: { fontSize: 15, fontWeight: "500", color: colors.text, fontVariant: ["tabular-nums"] },
  empty: { fontSize: 14, color: colors.textSecondary, padding: 16 },
  disclaimer: { fontSize: 12, color: colors.textMuted, lineHeight: 18 },
});
