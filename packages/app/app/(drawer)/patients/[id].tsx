import React, { useCallback, useState } from "react";
import { View, Text, ScrollView, StyleSheet, Pressable } from "react-native";
import { useLocalSearchParams, useRouter, useFocusEffect, useNavigation } from "expo-router";
import { GetPatientBalance, PatientBalance, OVERDUE_AFTER_DAYS, Patient, PaymentMethod, ClinicalNote, NO_SHOW_CHARGE_NOTE, SessionStatus, Session } from "@consientemente/core";
import { usePatientStore } from "../../../src/stores/patientStore";
import { useSessionStore } from "../../../src/stores/sessionStore";
import { usePaymentStore } from "../../../src/stores/paymentStore";
import { useClinicStore } from "../../../src/stores/clinicStore";
import { useClinicalNoteStore } from "../../../src/stores/clinicalNoteStore";
import { createPaymentRepository } from "../../../src/adapters/repositoryFactory";
import { SessionFormModal, SessionFormInput } from "../../../src/components/SessionFormModal";
import { PaymentMethodModal } from "../../../src/components/PaymentMethodModal";
import { NoteEditorModal } from "../../../src/components/NoteEditorModal";
import { formatCurrency, getFrequencyLabel, getStatusLabel, getInvoiceLabel, getWeekDayLabel, getPaymentMethodLabel } from "../../../src/utils/formatters";
import { formatDate, formatTime, fromDateKey } from "../../../src/utils/date";
import { displayAge, displayIsMinor } from "../../../src/utils/birthdays";
import { reminderUrl, sendReminder } from "../../../src/utils/reminders";
import { setDocumentTitle } from "../../../src/utils/documentTitle";
import { openReceipt } from "../../../src/utils/receipt";
import { slotWarnings } from "../../../src/utils/slotCheck";
import { regularSlotsOn } from "../../../src/utils/schedule";
import { getHoliday, getVacation } from "../../../src/utils/holidays";
import { askConfirm } from "../../../src/utils/alert";
import { attempt } from "../../../src/utils/errors";
import { t } from "../../../src/i18n";
import { colors, radius, type } from "../../../src/theme";
import { Button } from "../../../src/components/ui/Button";
import { Segmented } from "../../../src/components/ui/Segmented";
import { Badge, statusTone } from "../../../src/components/ui/Badge";
import { LoadingScreen } from "../../../src/components/ui/Spinner";

const balanceUseCase = new GetPatientBalance(createPaymentRepository());
type Tab = "summary" | "sessions" | "payments" | "notes";

export default function PatientDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const navigation = useNavigation();
  const { getById } = usePatientStore();
  const { sessions, loadByPatient: loadSessions, schedule, markReminderSent } = useSessionStore();
  const { payments, loadByPatient: loadPayments, markPaid, issueReceipt } = usePaymentStore();
  const profile = useClinicStore((s) => s.profile);
  const { notes, loadForPatient: loadNotes } = useClinicalNoteStore();
  const [paying, setPaying] = useState<{ id: string; amount: number } | null>(null);
  const [noteEditor, setNoteEditor] = useState<{ note: ClinicalNote | null } | null>(null);
  const [revealedNotes, setRevealedNotes] = useState<Set<string>>(new Set());
  const [balance, setBalance] = useState<PatientBalance | null>(null);
  // The patient this screen shows; drawer screens stay mounted, so it is checked against `id`.
  const [loaded, setLoaded] = useState<{ id: string; patient: Patient | null } | null>(null);
  const [showSessionModal, setShowSessionModal] = useState(false);
  const [tab, setTab] = useState<Tab>("summary");
  const [sessionFilter, setSessionFilter] = useState<"all" | "upcoming" | "past">("upcoming");

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [id])
  );

  async function loadData() {
    if (!id) return;
    if (loaded?.id !== id) {
      setLoaded(null);
      setTab("summary");
      setRevealedNotes(new Set());
    }
    try {
      const p = await getById(id);
      // Header and browser tab show the patient's name instead of the route ("patients/[id]").
      if (p) {
        navigation.setOptions({ title: p.name });
        setDocumentTitle(p.name);
      }
      await Promise.all([loadSessions(id), loadPayments(id), balanceUseCase.execute(id).then(setBalance), loadNotes(id)]);
      setLoaded({ id, patient: p });
    } catch (e) {
      console.error("patient detail:", e);
      setLoaded({ id, patient: null });
    }
  }

  if (!loaded || loaded.id !== id) return <LoadingScreen />;
  const patient = loaded.patient;
  if (!patient) {
    return (
      <View style={styles.center}>
        <Text style={styles.muted}>{t("patient.notFound")}</Text>
      </View>
    );
  }

  async function createSession(input: SessionFormInput) {
    const warnings = await slotWarnings(input.date, input.duration);
    if (warnings.length && !(await askConfirm(t("week.slotWarningTitle"), `${t("week.warnings")}\n• ${warnings.join("\n• ")}`, t("week.saveAnyway")))) return false;
    const created = await attempt(
      () =>
        schedule({
          patientId: input.patientId,
          date: input.date,
          duration: input.duration,
          notes: input.notes,
          typeId: input.typeId,
          fee: input.fee,
          videoLink: input.videoLink,
          status: SessionStatus.WAITING_CONFIRMATION,
        }),
      t("feedback.sessionCreated")
    );
    if (!created) return false;
    await loadSessions(id);
    return true;
  }

  async function handleMethodChosen(method: PaymentMethod) {
    if (!paying) return;
    const done = await attempt(() => markPaid(paying.id, method), t("feedback.paymentMarked", { amount: formatCurrency(paying.amount) }));
    setPaying(null);
    if (done !== undefined) setBalance(await balanceUseCase.execute(id));
  }

  async function handleReceipt(paymentId: string) {
    const issued = await attempt(() => issueReceipt(paymentId));
    if (issued) openReceipt(issued, patient!, profile);
  }

  async function remind(s: Session) {
    sendReminder(patient!, s);
    await attempt(() => markReminderSent(s.id));
  }

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const visibleSessions = sessions.filter((s) => s.cancelReason !== "RESCHEDULED" && s.cancelReason !== "REMOVED");
  const upcoming = visibleSessions.filter((s) => new Date(s.date) >= startOfToday).sort((a, b) => +new Date(a.date) - +new Date(b.date));
  const past = visibleSessions.filter((s) => new Date(s.date) < startOfToday).sort((a, b) => +new Date(b.date) - +new Date(a.date));
  const listed = sessionFilter === "upcoming" ? upcoming : sessionFilter === "past" ? past : [...upcoming, ...past];
  const nextSession = upcoming.find((s) => s.status !== SessionStatus.CANCELLED && new Date(s.date).getTime() > Date.now());
  // Regular sessions are created day by day; until then, the next regular slot is the next session.
  const nextDate = nextSession ? new Date(nextSession.date) : nextRegularSlot(patient);
  const sortedPayments = [...payments].sort((a, b) => +new Date(b.date) - +new Date(a.date));
  const minor = displayIsMinor(patient);

  const info: [string, string][] = [
    [t("patient.dni"), patient.dni],
    [t("patient.age"), t("patient.yearsOld", { age: displayAge(patient) })],
    ...(patient.birthDate && fromDateKey(patient.birthDate) ? [[t("patient.birthDate"), formatDate(fromDateKey(patient.birthDate)!)] as [string, string]] : []),
    ...(patient.phone ? [[t("patient.phone"), patient.phone] as [string, string]] : []),
    ...(patient.parentsNames ? [[t("patient.parentsNames"), patient.parentsNames] as [string, string]] : []),
    [t("patient.regularSchedule"), patient.regularSchedules.length ? patient.regularSchedules.map((s) => `${getWeekDayLabel(s.weekDay)} ${s.time}`).join(" · ") : t("calendar.noFixedSchedule")],
    [t("patient.paymentLabel"), `${getFrequencyLabel(patient.paymentFrequency)} · ${formatCurrency(patient.paymentAmount)}`],
    ...patient.bankAccounts.map((b) => [t("patient.bankAccount"), [b.bankName, b.alias, b.accountNumber].filter(Boolean).join(" · ")] as [string, string]),
    ...(patient.notes ? [[t("patient.notes"), patient.notes] as [string, string]] : []),
  ];

  return (
    <>
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <View style={styles.headerText}>
            <View style={styles.nameLine}>
              <Text style={styles.name}>{patient.name}</Text>
              {minor && <Badge tone="info" label={t("patient.minor")} />}
            </View>
            <Text style={styles.subtitle}>
              {nextDate ? t("patient.nextSession", { date: formatDate(nextDate), time: formatTime(nextDate) }) : t("patient.noNextSession")}
            </Text>
          </View>
          <View style={styles.headerActions}>
            <Button variant="secondary" icon="edit-2" label={t("common.edit")} onPress={() => router.push(`/(drawer)/patients/edit?id=${patient.id}`)} />
            <Button icon="plus" label={t("session.new")} onPress={() => setShowSessionModal(true)} />
          </View>
        </View>

        <View style={styles.balance}>
          <Figure label={t("balance.pending")} value={formatCurrency(balance?.pending ?? 0)} tone={balance && balance.pending > 0 ? colors.dangerText : undefined} />
          <Figure label={t("balance.paid")} value={formatCurrency(balance?.paid ?? 0)} />
          <Figure label={t("balance.charged")} value={formatCurrency(balance?.charged ?? 0)} />
        </View>
        {balance && balance.overdue > 0 ? (
          <Text style={styles.overdue}>
            {t("balance.overdue", { days: OVERDUE_AFTER_DAYS })}: {formatCurrency(balance.overdue)}
          </Text>
        ) : null}

        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: "summary", label: t("patient.tabSummary") },
            { value: "sessions", label: `${t("session.title")} · ${upcoming.length}` },
            { value: "payments", label: `${t("nav.payments")} · ${payments.length}` },
            { value: "notes", label: `${t("notes.title")} · ${notes.length}` },
          ]}
        />

        {tab === "summary" && (
          <View style={styles.card}>
            {info.map(([label, value], i) => (
              <View key={`${label}-${i}`} style={[styles.infoRow, i > 0 && styles.divider]}>
                <Text style={styles.infoLabel}>{label}</Text>
                <Text style={styles.infoValue}>{value}</Text>
              </View>
            ))}
          </View>
        )}

        {tab === "sessions" && (
          <View style={styles.section}>
            <Segmented
              value={sessionFilter}
              onChange={setSessionFilter}
              options={(["upcoming", "past", "all"] as const).map((f) => ({ value: f, label: t(`session.${f}`) }))}
            />
            {listed.length === 0 ? (
              <Text style={styles.muted}>{t("patient.noSessionsHere")}</Text>
            ) : (
              <View style={styles.card}>
                {listed.map((s, i) => {
                  const future = new Date(s.date).getTime() > Date.now();
                  const canRemind = future && s.status !== SessionStatus.CANCELLED && reminderUrl(patient, s) !== null;
                  return (
                    <View key={s.id} style={[styles.row, i > 0 && styles.divider]}>
                      <View style={styles.flex}>
                        <Text style={styles.rowTitle}>{formatDate(new Date(s.date))}</Text>
                        <Text style={styles.rowMeta}>
                          {formatTime(new Date(s.date))} · {s.duration} min
                        </Text>
                      </View>
                      {canRemind && (
                        <Button size="sm" variant="ghost" icon="message-circle" label={s.reminderSentAt ? t("reminder.sentShort") : t("reminder.send")} onPress={() => remind(s)} />
                      )}
                      <Badge tone={statusTone(s.status)} label={getStatusLabel(s.status)} />
                    </View>
                  );
                })}
              </View>
            )}
          </View>
        )}

        {tab === "payments" && (
          <View style={styles.section}>
            {sortedPayments.length === 0 ? (
              <Text style={styles.muted}>{t("balance.noPayments")}</Text>
            ) : (
              <View style={styles.card}>
                {sortedPayments.map((p, i) => (
                  <View key={p.id} style={[styles.row, i > 0 && styles.divider]}>
                    <View style={styles.flex}>
                      <Text style={styles.rowTitle}>{formatCurrency(p.amount)}</Text>
                      <Text style={styles.rowMeta}>
                        {formatDate(new Date(p.date))} ·{" "}
                        {p.sessionId ? (p.notes === NO_SHOW_CHARGE_NOTE ? t("noShow.charge") : t("balance.sessionCharge")) : getFrequencyLabel(p.frequency)}
                        {p.status === "PAID" ? ` · ${getInvoiceLabel(p.invoiceStatus)}` : ""}
                        {p.status === "PAID" && p.method ? ` · ${getPaymentMethodLabel(p.method)}` : ""}
                      </Text>
                    </View>
                    {p.status !== "PAID" ? (
                      <Button size="sm" variant="secondary" icon="check" label={t("payment.markPaid")} onPress={() => setPaying({ id: p.id, amount: p.amount })} />
                    ) : (
                      <Button size="sm" variant="ghost" icon="file-text" label={t("payment.receipt")} onPress={() => handleReceipt(p.id)} />
                    )}
                    <Badge tone={statusTone(p.status)} label={getStatusLabel(p.status)} />
                  </View>
                ))}
              </View>
            )}
          </View>
        )}

        {tab === "notes" && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.privacy}>{t("notes.privacyHint")}</Text>
              <Button size="sm" icon="plus" label={t("notes.new")} onPress={() => setNoteEditor({ note: null })} />
            </View>
            {notes.length === 0 ? (
              <Text style={styles.muted}>{t("notes.none")}</Text>
            ) : (
              <View style={styles.card}>
                {notes.map((n, i) => {
                  const revealed = revealedNotes.has(n.id);
                  return (
                    <View key={n.id} style={[styles.noteRow, i > 0 && styles.divider]}>
                      <View style={styles.row2}>
                        <Pressable
                          style={styles.flex}
                          onPress={() =>
                            setRevealedNotes((prev) => {
                              const next = new Set(prev);
                              revealed ? next.delete(n.id) : next.add(n.id);
                              return next;
                            })
                          }
                        >
                          <Text style={styles.rowTitle}>{formatDate(n.date)}</Text>
                          <Text style={styles.rowMeta}>{t(`notes.template${n.template}`)}{n.sessionId ? ` · ${t("notes.fromSession")}` : ""}</Text>
                        </Pressable>
                        <Button
                          size="sm"
                          variant="ghost"
                          icon={revealed ? "eye-off" : "eye"}
                          label={revealed ? t("notes.hide") : t("notes.show")}
                          onPress={() =>
                            setRevealedNotes((prev) => {
                              const next = new Set(prev);
                              revealed ? next.delete(n.id) : next.add(n.id);
                              return next;
                            })
                          }
                        />
                        <Button size="sm" variant="ghost" icon="edit-2" label={t("common.edit")} onPress={() => setNoteEditor({ note: n })} />
                      </View>
                      {revealed && <Text style={styles.noteContent}>{n.content}</Text>}
                    </View>
                  );
                })}
              </View>
            )}
          </View>
        )}
      </ScrollView>

      <NoteEditorModal
        visible={noteEditor !== null}
        patientId={patient.id}
        patientName={patient.name}
        note={noteEditor?.note ?? null}
        date={new Date()}
        onClose={() => setNoteEditor(null)}
      />
      <PaymentMethodModal
        visible={paying !== null}
        subtitle={paying ? `${patient.name} · ${formatCurrency(paying.amount)}` : undefined}
        onSelect={handleMethodChosen}
        onClose={() => setPaying(null)}
      />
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

/** First regular slot from now on (next 4 weeks) that is not on a holiday or vacation day. */
function nextRegularSlot(patient: Patient): Date | null {
  const today = new Date();
  for (let i = 0; i < 28; i++) {
    const day = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i);
    if (getHoliday(day) || getVacation(day)) continue;
    const slot = regularSlotsOn(day, [patient]).map((s) => s.date).find((d) => d.getTime() > Date.now());
    if (slot) return slot;
  }
  return null;
}

function Figure({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <View style={styles.figure}>
      <Text style={styles.figureLabel}>{label}</Text>
      <Text style={[styles.figureValue, tone ? { color: tone } : null]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: 24, paddingBottom: 48, gap: 20, maxWidth: 880, width: "100%", alignSelf: "center" },
  center: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: colors.background },
  flex: { flex: 1, minWidth: 0 },
  header: { flexDirection: "row", alignItems: "flex-start", gap: 16, flexWrap: "wrap" },
  headerText: { flex: 1, minWidth: 260 },
  headerActions: { flexDirection: "row", gap: 8 },
  nameLine: { flexDirection: "row", alignItems: "center", gap: 10, flexWrap: "wrap" },
  name: { ...type.display, color: colors.text },
  subtitle: { fontSize: 14, color: colors.textSecondary, marginTop: 4 },
  balance: { flexDirection: "row", flexWrap: "wrap", borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.border },
  figure: { flexGrow: 1, flexBasis: 160, paddingVertical: 12 },
  figureLabel: { fontSize: 13, color: colors.textSecondary },
  figureValue: { fontSize: 18, fontWeight: "600", color: colors.text, marginTop: 2, fontVariant: ["tabular-nums"] },
  overdue: { fontSize: 13, color: colors.dangerText, marginTop: -8 },
  section: { gap: 12 },
  sectionHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  infoRow: { flexDirection: "row", gap: 16, paddingVertical: 10, paddingHorizontal: 16 },
  infoLabel: { width: 150, fontSize: 13, color: colors.textSecondary, paddingTop: 1 },
  infoValue: { flex: 1, fontSize: 15, color: colors.text },
  row: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10, paddingHorizontal: 16 },
  row2: { flexDirection: "row", alignItems: "center", gap: 6 },
  rowTitle: { fontSize: 15, color: colors.text, fontWeight: "500" },
  rowMeta: { fontSize: 13, color: colors.textSecondary, marginTop: 1 },
  noteRow: { paddingVertical: 10, paddingHorizontal: 16, gap: 8 },
  noteContent: { fontSize: 14, color: colors.text, lineHeight: 21, backgroundColor: colors.surfaceSoft, borderRadius: radius.md, padding: 12 },
  privacy: { flex: 1, fontSize: 13, color: colors.textMuted },
  muted: { fontSize: 14, color: colors.textSecondary },
});
