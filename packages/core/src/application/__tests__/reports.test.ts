import { describe, it, expect } from "vitest";
import { GetFinancialReport } from "../reports/GetFinancialReport";
import { ExportToCSV } from "../payments/ExportToCSV";
import { Payment } from "../../domain/entities/Payment";
import { Session } from "../../domain/entities/Session";
import { PaymentRepository } from "../../domain/ports/PaymentRepository";
import { SessionRepository } from "../../domain/ports/SessionRepository";
import { PatientRepository } from "../../domain/ports/PatientRepository";
import { PaymentStatus } from "../../domain/value-objects/PaymentStatus";
import { PaymentFrequency } from "../../domain/value-objects/PaymentFrequency";
import { InvoiceStatus } from "../../domain/value-objects/InvoiceStatus";
import { PaymentMethod } from "../../domain/value-objects/PaymentMethod";
import { SessionStatus } from "../../domain/value-objects/SessionStatus";

const nov = (d: number) => new Date(2026, 10, d, 12);
function pay(id: string, patientId: string, amount: number, date: Date, extra: Partial<Payment> = {}): Payment {
  return {
    id, patientId, sessionId: null, amount, date, frequency: PaymentFrequency.PER_SESSION, status: PaymentStatus.PAID,
    invoiceStatus: InvoiceStatus.PENDING, method: PaymentMethod.CASH, receiptNumber: null, notes: "", periodStart: null,
    periodEnd: null, paidAt: date, createdAt: date, updatedAt: date, ...extra,
  };
}
function ses(id: string, status: SessionStatus): Session {
  return { id, patientId: "ana", date: nov(5), duration: 50, notes: "", status, cancelReason: null, typeId: null, fee: null, videoLink: "", reminderSentAt: null, createdAt: nov(1), updatedAt: nov(1) };
}

const payments = [
  pay("1", "ana", 110000, nov(3), { invoiceStatus: InvoiceStatus.ISSUED, method: PaymentMethod.TRANSFER }),
  pay("2", "ana", 150000, nov(10)),
  pay("3", "bruno", 220000, nov(20), { invoiceStatus: InvoiceStatus.ISSUED, method: PaymentMethod.TRANSFER }),
  pay("4", "bruno", 80000, new Date(2026, 9, 1), { status: PaymentStatus.PENDING, paidAt: null, method: null }),
  pay("5", "ana", 150000, nov(25), { status: PaymentStatus.PENDING, paidAt: null, method: null }),
  pay("6", "ana", 500000, new Date(2026, 2, 1)), // March: only in year-to-date
  pay("7", "ana", 999, new Date(2025, 11, 31)), // previous year: nowhere
];
const repos = () => ({
  paymentRepo: { findAll: async () => payments } as unknown as PaymentRepository,
  sessionRepo: { findByDateRange: async () => [ses("a", SessionStatus.COMPLETED), ses("b", SessionStatus.COMPLETED), ses("c", SessionStatus.NO_SHOW), ses("d", SessionStatus.CANCELLED), ses("e", SessionStatus.CONFIRMED)] } as unknown as SessionRepository,
  patientRepo: { findAll: async () => [{ id: "ana", name: "Ana" }, { id: "bruno", name: "Bruno" }] } as unknown as PatientRepository,
});

describe("GetFinancialReport", () => {
  it("summarises November 2026", async () => {
    const r = repos();
    const report = await new GetFinancialReport(r.paymentRepo, r.sessionRepo, r.patientRepo).execute(new Date(2026, 10, 1), new Date(2026, 11, 1), new Date(2026, 10, 30));
    expect(report.collected).toBe(480000);
    expect(report.collectedCount).toBe(3);
    expect(report.byMethod).toEqual({ TRANSFER: 330000, CASH: 150000 });
    expect(report.charged).toBe(630000);
    expect(report.invoiced).toEqual({ total: 330000, iva: 30000, base: 300000, count: 2 });
    expect(report.notInvoiced).toBe(150000);
    expect(report.byPatient.map((p) => [p.name, p.collected, p.charged])).toEqual([["Ana", 260000, 410000], ["Bruno", 220000, 220000]]);
    expect(report.debtors.map((d) => [d.name, d.pending, d.overdue])).toEqual([["Ana", 150000, 0], ["Bruno", 80000, 80000]]);
    expect(report.sessions).toEqual({ booked: 4, attended: 2, noShow: 1, cancelled: 1, noShowRate: 1 / 3 });
    expect(report.yearToDate).toBe(980000);
  });
});

describe("ExportToCSV with names", () => {
  it("adds the patient name (quoted) and method", async () => {
    const repo = { findByDateRange: async () => [pay("1", "ana", 110000, nov(3), { method: PaymentMethod.TRANSFER })] } as unknown as PaymentRepository;
    const csv = await new ExportToCSV(repo).execute({ patientNames: { ana: 'Ana "La" Gómez' } });
    expect(csv.split("\n")[1].endsWith(',"Ana ""La"" Gómez",TRANSFER')).toBe(true);
  });

  it("writes local dates and defuses formula-like text", async () => {
    const evening = new Date(2026, 10, 3, 22, 30);
    const repo = { findByDateRange: async () => [pay("1", "ana", 110000, evening, { notes: "=HYPERLINK(\"x\")" })] } as unknown as PaymentRepository;
    const row = (await new ExportToCSV(repo).execute({ patientNames: { ana: "+Ana" } })).split("\n")[1];
    expect(row).toContain(",2026-11-03 22:30,");
    expect(row).toContain(`"'=HYPERLINK(""x"")"`);
    expect(row).toContain(`"'+Ana"`);
  });
});
