import { Payment } from "../../domain/entities/Payment";
import { PatientRepository } from "../../domain/ports/PatientRepository";
import { PaymentRepository } from "../../domain/ports/PaymentRepository";
import { SessionRepository } from "../../domain/ports/SessionRepository";
import { InvoiceStatus } from "../../domain/value-objects/InvoiceStatus";
import { PaymentStatus } from "../../domain/value-objects/PaymentStatus";
import { SessionStatus } from "../../domain/value-objects/SessionStatus";
import { CancelReason } from "../../domain/value-objects/CancelReason";
import { paidOn } from "../../domain/services/collected";
import { OVERDUE_AFTER_DAYS } from "../attendance/GetPatientBalance";

/** Paraguay: fees include 10% IVA, so the tax inside an amount is amount / 11. */
export const IVA_RATE = 0.1;

export interface PatientFinancials {
  patientId: string;
  name: string;
  collected: number;
  charged: number;
}

export interface Debtor {
  patientId: string;
  name: string;
  pending: number;
  overdue: number;
  oldest: Date;
}

export interface FinancialReport {
  from: Date;
  to: Date;
  /** Paid in the period (by payment date of collection). */
  collected: number;
  collectedCount: number;
  /** Collected per payment method; "UNSPECIFIED" for old records without one. */
  byMethod: Record<string, number>;
  byPatient: PatientFinancials[];
  /** Everything charged in the period (any status). */
  charged: number;
  /** Collected with an issued invoice, with the IVA included in it. */
  invoiced: { total: number; iva: number; base: number; count: number };
  /** Collected without an invoice issued yet. */
  notInvoiced: number;
  /** All unpaid balances (any date), largest first. */
  debtors: Debtor[];
  sessions: { booked: number; attended: number; noShow: number; cancelled: number; noShowRate: number };
  /** Collected from 1 January of the period's year to the end of the period (IRP reference). */
  yearToDate: number;
}

export class GetFinancialReport {
  constructor(
    private readonly paymentRepo: PaymentRepository,
    private readonly sessionRepo: SessionRepository,
    private readonly patientRepo: PatientRepository,
  ) {}

  /** `from` inclusive, `to` exclusive. */
  async execute(from: Date, to: Date, now: Date = new Date()): Promise<FinancialReport> {
    const [payments, sessions, patients] = await Promise.all([
      this.paymentRepo.findAll(),
      this.sessionRepo.findByDateRange(from, to),
      this.patientRepo.findAll(),
    ]);
    const nameOf = (id: string) => patients.find((p) => p.id === id)?.name ?? "";
    const inRange = (d: Date) => d >= from && d < to;

    const paid = payments.filter((p) => p.status === PaymentStatus.PAID);
    const collectedHere = paid.filter((p) => inRange(paidOn(p)));
    const chargedHere = payments.filter((p) => inRange(new Date(p.date)));

    const byMethod: Record<string, number> = {};
    for (const p of collectedHere) byMethod[p.method ?? "UNSPECIFIED"] = (byMethod[p.method ?? "UNSPECIFIED"] ?? 0) + p.amount;

    const perPatient = new Map<string, PatientFinancials>();
    const entry = (id: string) => {
      if (!perPatient.has(id)) perPatient.set(id, { patientId: id, name: nameOf(id), collected: 0, charged: 0 });
      return perPatient.get(id)!;
    };
    for (const p of collectedHere) entry(p.patientId).collected += p.amount;
    for (const p of chargedHere) entry(p.patientId).charged += p.amount;

    const invoicedTotal = collectedHere.filter((p) => p.invoiceStatus === InvoiceStatus.ISSUED).reduce((s, p) => s + p.amount, 0);
    const iva = Math.round((invoicedTotal * IVA_RATE) / (1 + IVA_RATE));

    const overdueBefore = new Date(now.getFullYear(), now.getMonth(), now.getDate() - OVERDUE_AFTER_DAYS);
    const debts = new Map<string, Debtor>();
    for (const p of payments.filter((x) => x.status !== PaymentStatus.PAID)) {
      const d = debts.get(p.patientId) ?? { patientId: p.patientId, name: nameOf(p.patientId), pending: 0, overdue: 0, oldest: new Date(p.date) };
      d.pending += p.amount;
      if (p.status === PaymentStatus.OVERDUE || new Date(p.date) < overdueBefore) d.overdue += p.amount;
      if (new Date(p.date) < d.oldest) d.oldest = new Date(p.date);
      debts.set(p.patientId, d);
    }

    const attended = sessions.filter((s) => s.status === SessionStatus.COMPLETED).length;
    const noShow = sessions.filter((s) => s.status === SessionStatus.NO_SHOW).length;
    // A RESCHEDULED placeholder only marks a regular slot whose session moved: neither booked nor cancelled.
    const counted = sessions.filter((s) => s.cancelReason !== CancelReason.RESCHEDULED);
    const cancelled = counted.filter((s) => s.status === SessionStatus.CANCELLED).length;

    const yearStart = new Date(new Date(to.getTime() - 1).getFullYear(), 0, 1);
    const yearToDate = paid.filter((p) => paidOn(p) >= yearStart && paidOn(p) < to).reduce((s, p) => s + p.amount, 0);

    const sum = (list: Payment[]) => list.reduce((s, p) => s + p.amount, 0);
    return {
      from,
      to,
      collected: sum(collectedHere),
      collectedCount: collectedHere.length,
      byMethod,
      byPatient: [...perPatient.values()].sort((a, b) => b.collected - a.collected || b.charged - a.charged),
      charged: sum(chargedHere),
      invoiced: { total: invoicedTotal, iva, base: invoicedTotal - iva, count: collectedHere.filter((p) => p.invoiceStatus === InvoiceStatus.ISSUED).length },
      notInvoiced: sum(collectedHere.filter((p) => p.invoiceStatus !== InvoiceStatus.ISSUED)),
      debtors: [...debts.values()].sort((a, b) => b.pending - a.pending),
      sessions: {
        booked: counted.length - cancelled,
        attended,
        noShow,
        cancelled,
        noShowRate: attended + noShow > 0 ? noShow / (attended + noShow) : 0,
      },
      yearToDate,
    };
  }
}
