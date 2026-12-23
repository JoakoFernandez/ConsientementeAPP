import { PaymentRepository } from "../../domain/ports/PaymentRepository";

const pad = (n: number) => String(n).padStart(2, "0");
/** Local "YYYY-MM-DD HH:MM", so an evening payment stays on its own day in a spreadsheet. */
const localStamp = (d: Date | null) =>
  d ? `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}` : "";
/** Quoted text cell; a leading = + - @ is prefixed with ' so spreadsheets don't run it as a formula. */
const text = (value: string) => `"${(/^[=+\-@\t\r]/.test(value) ? "'" + value : value).replace(/"/g, '""')}"`;

export class ExportToCSV {
  constructor(private readonly paymentRepo: PaymentRepository) {}

  async execute(input: ExportCSVInput): Promise<string> {
    const from = input.from ?? new Date(0);
    const to = input.to ?? new Date(8.64e15);
    const payments = await this.paymentRepo.findByDateRange(from, to);

    const headers = [
      "ID",
      "PatientID",
      "Amount",
      "Date",
      "Frequency",
      "Status",
      "InvoiceStatus",
      "Notes",
      "PeriodStart",
      "PeriodEnd",
      "PaidAt",
      "PatientName",
      "Method",
    ];

    const rows = payments.map((p) => [
      p.id,
      p.patientId,
      p.amount.toString(),
      localStamp(p.date),
      p.frequency,
      p.status,
      p.invoiceStatus,
      text(p.notes),
      localStamp(p.periodStart),
      localStamp(p.periodEnd),
      localStamp(p.paidAt),
      text(input.patientNames?.[p.patientId] ?? ""),
      p.method ?? "",
    ]);

    return [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
  }
}

export interface ExportCSVInput {
  from?: Date;
  to?: Date;
  /** patientId -> name, to make the file readable in a spreadsheet. */
  patientNames?: Record<string, string>;
}
