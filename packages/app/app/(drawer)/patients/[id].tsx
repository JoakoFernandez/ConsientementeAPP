import React, { useCallback, useState } from "react";
import { View, Text, ScrollView, StyleSheet, ActivityIndicator, TouchableOpacity } from "react-native";
import { useLocalSearchParams, useRouter, useFocusEffect, useNavigation } from "expo-router";
import { usePatientStore } from "../../../src/stores/patientStore";
import { useSessionStore } from "../../../src/stores/sessionStore";
import { usePaymentStore } from "../../../src/stores/paymentStore";
import { GetPatientBalance, PatientBalance, OVERDUE_AFTER_DAYS } from "@consientemente/core";
import { createPaymentRepository } from "../../../src/adapters/repositoryFactory";
import { SessionFormModal, SessionFormInput } from "../../../src/components/SessionFormModal";
import { formatCurrency, getFrequencyLabel, getStatusColor, getStatusLabel, getInvoiceLabel, getWeekDayLabel } from "../../../src/utils/formatters";
import { formatDate, formatTime, fromDateKey } from "../../../src/utils/date";
import { displayAge } from "../../../src/utils/birthdays";
import { reminderUrl, sendReminder } from "../../../src/utils/reminders";
import { setDocumentTitle } from "../../../src/utils/documentTitle";
import { PaymentMethodModal } from "../../../src/components/PaymentMethodModal";
import { openReceipt } from "../../../src/utils/receipt";
import { useClinicStore } from "../../../src/stores/clinicStore";
import { PaymentMethod, ClinicalNote, NO_SHOW_CHARGE_NOTE } from "@consientemente/core";
import { NoteEditorModal } from "../../../src/components/NoteEditorModal";
import { useClinicalNoteStore } from "../../../src/stores/clinicalNoteStore";
import { getPaymentMethodLabel } from "../../../src/utils/formatters";
import { t } from "../../../src/i18n";
import { colors, radius, cardShadow } from "../../../src/theme";

const balanceUseCase = new GetPatientBalance(createPaymentRepository());

export default function PatientDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const navigation = useNavigation();
  const { getById } = usePatientStore();
  const { sessions, loadByPatient: loadSessions, schedule } = useSessionStore();
  const { payments, loadByPatient: loadPayments, markPaid, issueReceipt } = usePaymentStore();
  const profile = useClinicStore((s) => s.profile);
  const [payingId, setPayingId] = useState<string | null>(null);
  const { notes, loadForPatient: loadNotes } = useClinicalNoteStore();
  const [noteEditor, setNoteEditor] = useState<{ note: ClinicalNote | null } | null>(null);
  const [revealedNotes, setRevealedNotes] = useState<Set<string>>(new Set());
  const [balance, setBalance] = useState<PatientBalance | null>(null);
  const [patient, setPatient] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [showSessionModal, setShowSessionModal] = useState(false);
  const [sessionFilter, setSessionFilter] = useState<"all" | "upcoming" | "past">("all");

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [id])
  );

  async function loadData() {
    if (!id) return;
    const p = await getById(id);
    setPatient(p);
    // Header and browser tab show the patient's name instead of the route ("patients/[id]").
    if (p) {
      navigation.setOptions({ title: p.name });
      setDocumentTitle(p.name);
    }
    setRevealedNotes(new Set());
    await Promise.all([loadSessions(id), loadPayments(id), balanceUseCase.execute(id).then(setBalance), loadNotes(id)]);
    setLoading(false);
  }

  async function createSession(input: SessionFormInput) {
    await schedule({
      patientId: input.patientId,
      date: input.date,
      duration: input.duration,
      notes: input.notes,
      typeId: input.typeId,
      fee: input.fee,
      videoLink: input.videoLink,
      status: "WAITING_CONFIRMATION" as any,
    });
    await loadSessions(id);
  }

  if (loading) {
    return <View style={styles.center}><ActivityIndicator size="large" color={colors.primary} /></View>;
  }
  if (!patient) {
    return <View style={styles.center}><Text style={styles.notFound}>{t("patient.notFound")}</Text></View>;
  }

  async function handleMethodChosen(method: PaymentMethod) {
    if (payingId) await markPaid(payingId, method);
    setPayingId(null);
    setBalance(await balanceUseCase.execute(id));
  }

  async function handleReceipt(paymentId: string) {
    openReceipt(await issueReceipt(paymentId), patient, profile);
  }

  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const sortedSessions = [...sessions].sort((a: any, b: any) => new Date(b.date).getTime() - new Date(a.date).getTime());
  let filteredSessions = sortedSessions;
  if (sessionFilter === "upcoming") {
    filteredSessions = sortedSessions.filter((s: any) => new Date(s.date).getTime() >= now.getTime());
  } else if (sessionFilter === "past") {
    filteredSessions = sortedSessions.filter((s: any) => new Date(s.date).getTime() < now.getTime());
  }

  return (
    <>
      <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 40 }}>
      <View style={styles.headerCard}>
        <View style={styles.headerRow}>
          <Text style={styles.name}>{patient.name}</Text>
          <View style={styles.headerActions}>
            <TouchableOpacity
              style={styles.newSessionBtn}
              onPress={() => setShowSessionModal(true)}
            >
              <Text style={styles.newSessionBtnText}>+ {t("session.new")}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.editBtn}
              onPress={() => router.push(`/(drawer)/patients/edit?id=${patient.id}`)}
            >
              <Text style={styles.editBtnText}>{t("patient.edit")}</Text>
            </TouchableOpacity>
          </View>
        </View>
        <Text style={styles.dni}>{t("patient.dni")}: {patient.dni}</Text>
        <View style={styles.badgeRow}>
          <View style={[styles.badge, patient.ageCategory === "MINOR" ? styles.minorBadge : styles.adultBadge]}>
            <Text style={[styles.badgeText, patient.ageCategory === "MINOR" ? styles.minorText : styles.adultText]}>
              {patient.ageCategory === "MINOR" ? t("patient.minor") : t("patient.adult")} · {t("patient.yearsOld", { age: displayAge(patient) })}
            </Text>
          </View>
        </View>
        {patient.birthDate && fromDateKey(patient.birthDate) ? (
          <Text style={styles.info}>{t("patient.birthDate")}: {formatDate(fromDateKey(patient.birthDate)!)}</Text>
        ) : null}
        {patient.phone ? <Text style={styles.info}>{t("patient.phone")}: {patient.phone}</Text> : null}
        {patient.parentsNames && <Text style={styles.parents}>{t("patient.parentsNames")}: {patient.parentsNames}</Text>}
        {patient.bankAccounts?.length ? (
          <View style={styles.bankList}>
            {patient.bankAccounts.map((b: any, i: number) => (
              <Text key={i} style={styles.info}>
                {t("patient.bankAccount")}: {b.bankName ? `${b.bankName} · ` : ""}{b.alias ? `${b.alias} · ` : ""}{b.accountNumber}
              </Text>
            ))}
          </View>
        ) : null}
        {patient.regularSchedules?.length ? (
          <View style={styles.scheduleList}>
            {patient.regularSchedules.map((s: any, i: number) => (
              <Text key={i} style={styles.info}>
                {t("patient.regularSchedule")}: {getWeekDayLabel(s.weekDay)} {s.time}
              </Text>
            ))}
          </View>
        ) : null}
        <Text style={styles.info}>{t("patient.paymentLabel")}: {getFrequencyLabel(patient.paymentFrequency)} - {formatCurrency(patient.paymentAmount)}</Text>
        {patient.notes ? <Text style={styles.notes}>{t("patient.notes")}: {patient.notes}</Text> : null}
      </View>

      <View style={styles.notesHeader}>
        <Text style={styles.sectionTitle}>{t("notes.title")}</Text>
        <TouchableOpacity style={styles.newNoteBtn} onPress={() => setNoteEditor({ note: null })}>
          <Text style={styles.newNoteText}>+ {t("notes.new")}</Text>
        </TouchableOpacity>
      </View>
      {notes.length === 0 && <Text style={styles.emptyText}>{t("notes.none")}</Text>}
      {notes.map((n) => {
        const revealed = revealedNotes.has(n.id);
        return (
          <View key={n.id} style={styles.itemCard}>
            <View style={styles.itemRow}>
              <Text style={styles.itemDate}>
                {formatDate(n.date)} · {t(`notes.template${n.template}`)}
              </Text>
              <View style={styles.noteActions}>
                <TouchableOpacity
                  onPress={() =>
                    setRevealedNotes((prev) => {
                      const next = new Set(prev);
                      revealed ? next.delete(n.id) : next.add(n.id);
                      return next;
                    })
                  }
                >
                  <Text style={styles.noteLink}>{revealed ? t("notes.hide") : t("notes.show")}</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setNoteEditor({ note: n })}>
                  <Text style={styles.noteLink}>{t("common.edit")}</Text>
                </TouchableOpacity>
              </View>
            </View>
            {n.sessionId ? <Text style={styles.itemDetail}>{t("notes.linkedSession", { date: formatDate(n.date) })}</Text> : null}
            <Text style={revealed ? styles.noteContent : styles.notePrivate}>{revealed ? n.content : t("notes.private")}</Text>
          </View>
        );
      })}

      <Text style={styles.sectionTitle}>{t("balance.title")}</Text>
      <View style={styles.statsRow}>
        <View style={styles.stat}><Text style={styles.statNum}>{formatCurrency(balance?.charged ?? 0)}</Text><Text style={styles.statLabel}>{t("balance.charged")}</Text></View>
        <View style={styles.stat}><Text style={[styles.statNum, { color: colors.success }]}>{formatCurrency(balance?.paid ?? 0)}</Text><Text style={styles.statLabel}>{t("balance.paid")}</Text></View>
        <View style={styles.stat}><Text style={[styles.statNum, { color: colors.danger }]}>{formatCurrency(balance?.pending ?? 0)}</Text><Text style={styles.statLabel}>{t("balance.pending")}</Text></View>
      </View>
      {balance && balance.overdue > 0 ? (
        <Text style={styles.overdueText}>
          {t("balance.overdue", { days: OVERDUE_AFTER_DAYS })}: {formatCurrency(balance.overdue)}
        </Text>
      ) : null}

      <Text style={styles.sectionTitle}>{t("session.title")}</Text>
      <View style={styles.filterRow}>
        {(["all", "upcoming", "past"] as const).map((f) => (
          <TouchableOpacity
            key={f}
            style={[styles.filterChip, sessionFilter === f && styles.filterChipActive]}
            onPress={() => setSessionFilter(f)}
          >
            <Text style={[styles.filterChipText, sessionFilter === f && styles.filterChipTextActive]}>
              {t(`session.${f}`)}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
      {filteredSessions.length === 0 ? (
        <Text style={styles.emptyText}>{t("session.noSessions")}</Text>
      ) : (
        filteredSessions.map((s) => (
          <View key={s.id} style={styles.itemCard}>
            <View style={styles.itemRow}>
              <Text style={styles.itemDate}>{formatDate(new Date(s.date))}</Text>
              <View style={styles.statusBadge}>
                <View style={[styles.statusDot, { backgroundColor: getStatusColor(s.status) }]} />
                <Text style={styles.statusBadgeText}>{getStatusLabel(s.status)}</Text>
              </View>
            </View>
            <Text style={styles.itemDetail}>{formatTime(new Date(s.date))} · {s.duration}min</Text>
            {new Date(s.date).getTime() > Date.now() && s.status !== "CANCELLED" && reminderUrl(patient, s) && (
              <TouchableOpacity style={styles.markPaidBtn} onPress={() => sendReminder(patient, s)}>
                <Text style={styles.markPaidText}>{t("reminder.send")}</Text>
              </TouchableOpacity>
            )}
          </View>
        ))
      )}

      <Text style={styles.sectionTitle}>{t("balance.allPayments", { count: payments.length })}</Text>
      {payments.length === 0 && <Text style={styles.emptyText}>{t("balance.noPayments")}</Text>}
      {payments.map((p) => (
        <View key={p.id} style={styles.itemCard}>
          <View style={styles.itemRow}>
            <Text style={styles.itemDate}>{formatDate(new Date(p.date))} - {formatCurrency(p.amount)}</Text>
            <View style={styles.statusBadge}>
              <View style={[styles.statusDot, { backgroundColor: getStatusColor(p.status) }]} />
              <Text style={styles.statusBadgeText}>{getStatusLabel(p.status)}</Text>
            </View>
          </View>
          <Text style={styles.itemDetail}>
            {p.sessionId ? (p.notes === NO_SHOW_CHARGE_NOTE ? t("noShow.charge") : t("balance.sessionCharge")) : getFrequencyLabel(p.frequency)} · {getInvoiceLabel(p.invoiceStatus)}
            {p.method ? ` · ${getPaymentMethodLabel(p.method)}` : ""}
          </Text>
          {p.status !== "PAID" ? (
            <TouchableOpacity style={styles.markPaidBtn} onPress={() => setPayingId(p.id)}>
              <Text style={styles.markPaidText}>{t("payment.markPaid")}</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity style={styles.markPaidBtn} onPress={() => handleReceipt(p.id)}>
              <Text style={styles.markPaidText}>🧾 {t("payment.receipt")}</Text>
            </TouchableOpacity>
          )}
        </View>
      ))}
      </ScrollView>

      <NoteEditorModal
        visible={noteEditor !== null}
        patientId={patient.id}
        patientName={patient.name}
        note={noteEditor?.note ?? null}
        date={new Date()}
        onClose={() => setNoteEditor(null)}
      />
      <PaymentMethodModal visible={payingId !== null} onSelect={handleMethodChosen} onClose={() => setPayingId(null)} />
      <SessionFormModal
        visible={showSessionModal}
        patients={[patient]}
        selectedPatient={patient}
        initialDate={new Date()}
        onClose={() => setShowSessionModal(false)}
        onCreate={createSession}
      />
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  center: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: colors.background },
  notFound: { color: colors.textSecondary, fontSize: 16 },
  headerCard: { backgroundColor: colors.surface, margin: radius.md, borderRadius: radius.md, padding: radius.lg, ...cardShadow },
  name: { fontSize: 20, fontWeight: "700", color: colors.text },
  headerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  headerActions: { flexDirection: "row", gap: 6, alignItems: "center" },
  newSessionBtn: { backgroundColor: colors.primary, borderRadius: 6, paddingHorizontal: 10, paddingVertical: 6 },
  newSessionBtnText: { color: colors.white, fontSize: 12, fontWeight: "700" },
  editBtn: { backgroundColor: colors.primaryLight, borderRadius: 6, paddingHorizontal: 10, paddingVertical: 6 },
  editBtnText: { color: colors.primaryDark, fontSize: 12, fontWeight: "700" },
  dni: { fontSize: 14, color: colors.textSecondary, marginTop: 2 },
  badgeRow: { flexDirection: "row", marginTop: 8 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6 },
  minorBadge: { backgroundColor: colors.infoLight },
  adultBadge: { backgroundColor: colors.surfaceMuted },
  badgeText: { fontSize: 12, fontWeight: "600" },
  minorText: { color: colors.infoText },
  adultText: { color: colors.textSecondary },
  parents: { fontSize: 13, color: colors.text, marginTop: 8 },
  scheduleList: { marginTop: 2 },
  bankList: { marginTop: 2 },
  info: { fontSize: 13, color: colors.text, marginTop: 4 },
  notes: { fontSize: 12, color: colors.textSecondary, marginTop: 8, fontStyle: "italic" },
  notesHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginRight: radius.md },
  newNoteBtn: { backgroundColor: colors.primary, borderRadius: radius.sm, paddingHorizontal: 10, paddingVertical: 6, marginTop: 8 },
  newNoteText: { color: colors.white, fontSize: 12, fontWeight: "700" },
  noteActions: { flexDirection: "row", gap: 14 },
  noteLink: { color: colors.primaryDark, fontSize: 12, fontWeight: "700" },
  noteContent: { fontSize: 14, color: colors.text, marginTop: 6, lineHeight: 20 },
  notePrivate: { fontSize: 13, color: colors.textMuted, fontStyle: "italic", marginTop: 6 },
  overdueText: { color: colors.dangerText, fontWeight: "700", fontSize: 13, marginHorizontal: radius.md, marginBottom: 8 },
  markPaidBtn: {
    alignSelf: "flex-start", marginTop: 6, backgroundColor: colors.successLight, borderRadius: radius.sm,
    paddingHorizontal: 10, paddingVertical: 4,
  },
  markPaidText: { color: colors.successText, fontSize: 12, fontWeight: "700" },
  statsRow: { flexDirection: "row", marginHorizontal: radius.md, gap: 8, marginBottom: 8 },
  stat: { flex: 1, backgroundColor: colors.surface, borderRadius: radius.md, padding: radius.md, alignItems: "center", ...cardShadow },
  statNum: { fontSize: 16, fontWeight: "700", color: colors.text },
  statLabel: { fontSize: 11, color: colors.textSecondary, marginTop: 2 },
  sectionTitle: { fontSize: 16, fontWeight: "700", color: colors.text, marginLeft: radius.lg, marginTop: 8, marginBottom: 8 },
  itemCard: { backgroundColor: colors.surface, marginHorizontal: radius.md, marginVertical: 3, borderRadius: radius.sm, padding: radius.md, ...cardShadow },
  itemRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  itemDate: { fontSize: 14, fontWeight: "500", color: colors.text },
  statusDot: { width: 10, height: 10, borderRadius: 5 },
  itemDetail: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  filterRow: { flexDirection: "row", gap: 6, marginHorizontal: radius.md, marginBottom: 8 },
  filterChip: {
    flex: 1,
    paddingVertical: 6,
    borderRadius: 6,
    alignItems: "center",
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.border,
  },
  filterChipActive: { backgroundColor: colors.primary },
  filterChipText: { fontSize: 12, fontWeight: "600", color: colors.textSecondary },
  filterChipTextActive: { color: colors.white },
  emptyText: { color: colors.textMuted, fontStyle: "italic", marginHorizontal: radius.md, marginBottom: 8 },
  statusBadge: { flexDirection: "row", alignItems: "center", gap: 4 },
  statusBadgeText: { fontSize: 11, fontWeight: "600", color: colors.textSecondary },
});
