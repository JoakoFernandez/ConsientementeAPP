import React, { useCallback, useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, ActivityIndicator, Share, Platform } from "react-native";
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
import { colors, radius, cardShadow } from "../../src/theme";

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

  const range =
    mode === "month"
      ? getMonthRange(anchor)
      : { from: new Date(anchor.getFullYear(), 0, 1), to: new Date(anchor.getFullYear() + 1, 0, 1) };

  // Reload on focus so payments registered elsewhere are included.
  useFocusEffect(
    useCallback(() => {
      setReport(null);
      loadPatients();
      reportUseCase.execute(range.from, range.to).then(setReport);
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
    const fileName = `pagos-${mode === "month" ? toDateKey(range.from).slice(0, 7) : anchor.getFullYear()}.csv`;
    if (Platform.OS === "web") {
      // BOM so Excel opens the accents correctly.
      const url = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } else {
      await Share.share({ message: csv, title: fileName });
    }
  }

  const owed = report?.debtors.reduce((s, d) => s + d.pending, 0) ?? 0;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.toolbar}>
        {(["month", "year"] as Mode[]).map((m) => (
          <TouchableOpacity key={m} style={[styles.modeBtn, mode === m && styles.modeActive]} onPress={() => setMode(m)}>
            <Text style={[styles.modeText, mode === m && styles.modeTextActive]}>{t(`reports.${m}`)}</Text>
          </TouchableOpacity>
        ))}
        <TouchableOpacity style={styles.exportBtn} onPress={handleExport}>
          <Text style={styles.exportText}>{t("reports.exportCSV")}</Text>
        </TouchableOpacity>
      </View>
      <View style={styles.periodRow}>
        <TouchableOpacity onPress={() => shift(-1)} style={styles.arrow}>
          <Text style={styles.arrowText}>{"<"}</Text>
        </TouchableOpacity>
        <Text style={styles.period}>{periodLabel}</Text>
        <TouchableOpacity onPress={() => shift(1)} style={styles.arrow}>
          <Text style={styles.arrowText}>{">"}</Text>
        </TouchableOpacity>
      </View>

      {!report ? (
        <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 20 }} />
      ) : (
        <>
          <View style={styles.kpiRow}>
            <Kpi label={t("reports.collected")} value={formatCurrency(report.collected)} color={colors.successText} />
            <Kpi label={t("reports.charged")} value={formatCurrency(report.charged)} />
            <Kpi label={t("reports.owed")} value={formatCurrency(owed)} color={colors.dangerText} />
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
            {Object.keys(report.byMethod).length === 0 && <Text style={styles.muted}>{t("reports.nothing")}</Text>}
            {Object.entries(report.byMethod)
              .sort((a, b) => b[1] - a[1])
              .map(([method, amount]) => (
                <Row
                  key={method}
                  label={method === "UNSPECIFIED" ? t("reports.unspecified") : getPaymentMethodLabel(method)}
                  value={formatCurrency(amount)}
                />
              ))}
          </Section>

          <Section title={t("reports.byPatient")}>
            {report.byPatient.length === 0 && <Text style={styles.muted}>{t("reports.nothing")}</Text>}
            {report.byPatient.map((p) => (
              <Row
                key={p.patientId}
                label={p.name || t("common.unknown")}
                value={formatCurrency(p.collected)}
                detail={p.charged !== p.collected ? `${t("reports.charged")}: ${formatCurrency(p.charged)}` : undefined}
              />
            ))}
          </Section>

          <Section title={t("reports.debtors")}>
            {report.debtors.length === 0 && <Text style={styles.muted}>{t("reports.noDebtors")}</Text>}
            {report.debtors.map((d) => (
              <TouchableOpacity key={d.patientId} onPress={() => router.push(`/(drawer)/patients/${d.patientId}`)}>
                <Row
                  label={d.name || t("common.unknown")}
                  value={formatCurrency(d.pending)}
                  valueColor={colors.dangerText}
                  detail={[
                    t("reports.since", { date: formatDate(d.oldest) }),
                    d.overdue > 0 ? t("reports.overdueSince", { amount: formatCurrency(d.overdue) }) : "",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                />
              </TouchableOpacity>
            ))}
          </Section>

          <Section title={t("reports.taxTitle")}>
            <Row label={t("reports.invoiced")} value={formatCurrency(report.invoiced.total)} />
            <Row label={t("reports.ivaIncluded")} value={formatCurrency(report.invoiced.iva)} />
            <Row label={t("reports.taxBase")} value={formatCurrency(report.invoiced.base)} />
            <Row label={t("reports.notInvoiced")} value={formatCurrency(report.notInvoiced)} />
            <Row label={t("reports.yearToDate")} value={formatCurrency(report.yearToDate)} />
            <Text style={styles.disclaimer}>{t("reports.taxDisclaimer")}</Text>
          </Section>
        </>
      )}
    </ScrollView>
  );
}

function Kpi({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <View style={styles.kpi}>
      <Text style={[styles.kpiValue, color ? { color } : null]}>{value}</Text>
      <Text style={styles.kpiLabel}>{label}</Text>
    </View>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

function Row({ label, value, detail, valueColor }: { label: string; value: string; detail?: string; valueColor?: string }) {
  return (
    <View style={styles.row}>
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
  content: { padding: radius.md, maxWidth: 900, width: "100%", alignSelf: "center", paddingBottom: 40 },
  toolbar: { flexDirection: "row", gap: 8, alignItems: "center" },
  modeBtn: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: radius.sm, backgroundColor: colors.surfaceMuted },
  modeActive: { backgroundColor: colors.primary },
  modeText: { fontWeight: "700", color: colors.textSecondary },
  modeTextActive: { color: colors.white },
  exportBtn: { marginLeft: "auto", backgroundColor: colors.success, borderRadius: radius.sm, paddingHorizontal: 14, paddingVertical: 8 },
  exportText: { color: colors.white, fontWeight: "700" },
  periodRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", marginVertical: radius.md, gap: 16 },
  arrow: { paddingHorizontal: 12, paddingVertical: 4 },
  arrowText: { fontSize: 22, fontWeight: "700", color: colors.primary },
  period: { fontSize: 18, fontWeight: "700", color: colors.text, minWidth: 160, textAlign: "center" },
  kpiRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  kpi: {
    flexGrow: 1, flexBasis: 160, backgroundColor: colors.surface, borderRadius: radius.md, padding: radius.md,
    alignItems: "center", ...cardShadow,
  },
  kpiValue: { fontSize: 18, fontWeight: "800", color: colors.text },
  kpiLabel: { fontSize: 12, color: colors.textSecondary, marginTop: 2, textAlign: "center" },
  muted: { fontSize: 13, color: colors.textMuted, marginTop: 8 },
  section: { backgroundColor: colors.surface, borderRadius: radius.md, padding: radius.lg, marginTop: radius.md, ...cardShadow },
  sectionTitle: { fontSize: 15, fontWeight: "700", color: colors.text, marginBottom: 6 },
  row: { flexDirection: "row", alignItems: "center", paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.border },
  rowLabel: { fontSize: 14, color: colors.text },
  rowDetail: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  rowValue: { fontSize: 14, fontWeight: "700", color: colors.text },
  disclaimer: { fontSize: 12, color: colors.textMuted, marginTop: 10, lineHeight: 17 },
});
