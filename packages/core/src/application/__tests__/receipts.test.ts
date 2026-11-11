import { describe, it, expect, vi } from "vitest";
import { IssueReceipt } from "../receipts/IssueReceipt";
import { RegisterPayment } from "../payments/RegisterPayment";
import { MarkPaymentAsPaid } from "../payments/MarkPaymentAsPaid";
import { Payment } from "../../domain/entities/Payment";
import { ClinicProfile, CLINIC_PROFILE_DEFAULTS } from "../../domain/entities/ClinicProfile";
import { PaymentRepository } from "../../domain/ports/PaymentRepository";
import { ClinicProfileRepository } from "../../domain/ports/ClinicProfileRepository";
import { PaymentFrequency } from "../../domain/value-objects/PaymentFrequency";
import { PaymentMethod } from "../../domain/value-objects/PaymentMethod";
import { PaymentStatus } from "../../domain/value-objects/PaymentStatus";

function repos() {
  const payments = new Map<string, Payment>();
  let profile: ClinicProfile = { id: "clinic-1", clinicName: "C", psychologistName: "P", ...CLINIC_PROFILE_DEFAULTS, createdAt: new Date(), updatedAt: new Date() };
  const paymentRepo = {
    findById: vi.fn(async (id: string) => payments.get(id) ?? null),
    save: vi.fn(async (p: Payment) => { payments.set(p.id, { ...p }); }),
  } as unknown as PaymentRepository;
  const clinicRepo: ClinicProfileRepository = { get: async () => profile, save: async (p) => { profile = p; } };
  return { paymentRepo, clinicRepo, profile: () => profile };
}

const input = { patientId: "p1", amount: 150000, date: new Date(), frequency: PaymentFrequency.PER_SESSION };

describe("payment method", () => {
  it("is stored for paid payments and set when a pending one is paid", async () => {
    const r = repos();
    const paid = await new RegisterPayment(r.paymentRepo).execute({ ...input, method: PaymentMethod.TRANSFER });
    expect(paid.method).toBe(PaymentMethod.TRANSFER);
    const pending = await new RegisterPayment(r.paymentRepo).execute({ ...input, status: PaymentStatus.PENDING, method: PaymentMethod.CASH });
    expect(pending.method).toBeNull();
    await new MarkPaymentAsPaid(r.paymentRepo).execute(pending.id, PaymentMethod.QR);
    expect((await r.paymentRepo.findById(pending.id))?.method).toBe(PaymentMethod.QR);
  });
});

describe("IssueReceipt", () => {
  it("numbers receipts sequentially and only once per payment", async () => {
    const r = repos();
    const a = await new RegisterPayment(r.paymentRepo).execute({ ...input, method: PaymentMethod.CASH });
    const b = await new RegisterPayment(r.paymentRepo).execute({ ...input, method: PaymentMethod.CASH });
    const issue = new IssueReceipt(r.paymentRepo, r.clinicRepo);
    expect((await issue.execute(a.id)).receiptNumber).toBe(1);
    expect((await issue.execute(b.id)).receiptNumber).toBe(2);
    expect((await issue.execute(a.id)).receiptNumber).toBe(1);
    expect(r.profile().nextReceiptNumber).toBe(3);
  });

  it("refuses pending payments", async () => {
    const r = repos();
    const p = await new RegisterPayment(r.paymentRepo).execute({ ...input, status: PaymentStatus.PENDING });
    await expect(new IssueReceipt(r.paymentRepo, r.clinicRepo).execute(p.id)).rejects.toThrow("Only paid");
  });
});
