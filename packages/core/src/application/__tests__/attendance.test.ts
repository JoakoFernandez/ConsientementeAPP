import { describe, it, expect, vi } from "vitest";
import { MarkSessionAttendance } from "../attendance/MarkSessionAttendance";
import { GetPatientBalance } from "../attendance/GetPatientBalance";
import { Session } from "../../domain/entities/Session";
import { Payment } from "../../domain/entities/Payment";
import { Patient } from "../../domain/entities/Patient";
import { SessionRepository } from "../../domain/ports/SessionRepository";
import { PaymentRepository } from "../../domain/ports/PaymentRepository";
import { PatientRepository } from "../../domain/ports/PatientRepository";
import { SessionStatus } from "../../domain/value-objects/SessionStatus";
import { PaymentStatus } from "../../domain/value-objects/PaymentStatus";
import { PaymentFrequency } from "../../domain/value-objects/PaymentFrequency";
import { PatientAgeCategory } from "../../domain/value-objects/PatientAgeCategory";
import { InvoiceStatus } from "../../domain/value-objects/InvoiceStatus";
import { CLINIC_PROFILE_DEFAULTS } from "../../domain/entities/ClinicProfile";
import { ClinicProfileRepository } from "../../domain/ports/ClinicProfileRepository";
import { NO_SHOW_CHARGE_NOTE } from "../attendance/MarkSessionAttendance";
import { SetSessionStatus } from "../sessions/SetSessionStatus";

function repos() {
  const sessions = new Map<string, Session>();
  const payments = new Map<string, Payment>();
  const patients = new Map<string, Patient>();
  const sessionRepo = {
    findById: vi.fn(async (id: string) => sessions.get(id) ?? null),
    save: vi.fn(async (s: Session) => { sessions.set(s.id, { ...s }); }),
  } as unknown as SessionRepository;
  const paymentRepo = {
    findByPatientId: vi.fn(async (id: string) => [...payments.values()].filter((p) => p.patientId === id)),
    save: vi.fn(async (p: Payment) => { payments.set(p.id, { ...p }); }),
    delete: vi.fn(async (id: string) => { payments.delete(id); }),
  } as unknown as PaymentRepository;
  const patientRepo = { findById: vi.fn(async (id: string) => patients.get(id) ?? null) } as unknown as PatientRepository;
  return { sessions, payments, patients, sessionRepo, paymentRepo, patientRepo };
}

function patient(id: string, frequency: PaymentFrequency, amount: number): Patient {
  return {
    id, dni: "1", name: id, phone: "", bankAccounts: [], ageCategory: PatientAgeCategory.ADULT, age: 30, birthDate: null, parentsNames: "",
    regularSchedules: [], paymentFrequency: frequency, paymentAmount: amount, notes: "", isActive: true,
    createdAt: new Date(), updatedAt: new Date(),
  };
}

function session(id: string, patientId: string): Session {
  return {
    id, patientId, date: new Date(2026, 10, 10, 15, 0), duration: 50, notes: "",
    status: SessionStatus.CONFIRMED, cancelReason: null, typeId: null, fee: null, videoLink: "", reminderSentAt: null, createdAt: new Date(), updatedAt: new Date(),
  };
}

describe("MarkSessionAttendance", () => {
  it("creates one pending charge for an attended PER_SESSION session", async () => {
    const r = repos();
    r.patients.set("ana", patient("ana", PaymentFrequency.PER_SESSION, 150000));
    r.sessions.set("s1", session("s1", "ana"));
    const useCase = new MarkSessionAttendance(r.sessionRepo, r.paymentRepo, r.patientRepo);

    const { charge } = await useCase.execute("s1", true);
    expect(r.sessions.get("s1")?.status).toBe(SessionStatus.COMPLETED);
    expect(charge).toMatchObject({ amount: 150000, status: PaymentStatus.PENDING, sessionId: "s1" });
    expect(charge?.paidAt).toBeNull();

    await useCase.execute("s1", true); // marking again must not duplicate
    expect(r.payments.size).toBe(1);
  });

  it("removes the unpaid charge when switched to no-show, but keeps a paid one", async () => {
    const r = repos();
    r.patients.set("ana", patient("ana", PaymentFrequency.PER_SESSION, 150000));
    r.sessions.set("s1", session("s1", "ana"));
    const useCase = new MarkSessionAttendance(r.sessionRepo, r.paymentRepo, r.patientRepo);

    await useCase.execute("s1", true);
    await useCase.execute("s1", false);
    expect(r.sessions.get("s1")?.status).toBe(SessionStatus.NO_SHOW);
    expect(r.payments.size).toBe(0);

    const { charge } = await useCase.execute("s1", true);
    r.payments.set(charge!.id, { ...charge!, status: PaymentStatus.PAID });
    await useCase.execute("s1", false);
    expect(r.payments.size).toBe(1);
  });

  it("does not charge monthly patients or zero fees", async () => {
    const r = repos();
    r.patients.set("m", patient("m", PaymentFrequency.MONTHLY, 600000));
    r.patients.set("z", patient("z", PaymentFrequency.PER_SESSION, 0));
    r.sessions.set("s1", session("s1", "m"));
    r.sessions.set("s2", session("s2", "z"));
    const useCase = new MarkSessionAttendance(r.sessionRepo, r.paymentRepo, r.patientRepo);
    expect((await useCase.execute("s1", true)).charge).toBeNull();
    expect((await useCase.execute("s2", true)).charge).toBeNull();
    expect(r.payments.size).toBe(0);
  });

  it("throws for an unknown session", async () => {
    const r = repos();
    await expect(new MarkSessionAttendance(r.sessionRepo, r.paymentRepo, r.patientRepo).execute("nope", true)).rejects.toThrow("Session not found");
  });
});

describe("session fee and no-show policy", () => {
  const clinicWith = (noShowFeePercent: number): ClinicProfileRepository => ({
    get: async () => ({ id: "c", clinicName: "C", psychologistName: "", ...CLINIC_PROFILE_DEFAULTS, noShowFeePercent, createdAt: new Date(), updatedAt: new Date() }),
    save: async () => {},
  });

  it("charges the session's own fee, even for monthly patients", async () => {
    const r = repos();
    r.patients.set("m", patient("m", PaymentFrequency.MONTHLY, 600000));
    r.sessions.set("s1", { ...session("s1", "m"), fee: 250000 });
    const { charge } = await new MarkSessionAttendance(r.sessionRepo, r.paymentRepo, r.patientRepo).execute("s1", true);
    expect(charge?.amount).toBe(250000);
  });

  it("charges the no-show percentage and switches the charge with attendance", async () => {
    const r = repos();
    r.patients.set("ana", patient("ana", PaymentFrequency.PER_SESSION, 150000));
    r.sessions.set("s1", session("s1", "ana"));
    const useCase = new MarkSessionAttendance(r.sessionRepo, r.paymentRepo, r.patientRepo, clinicWith(50));

    const noShow = (await useCase.execute("s1", false)).charge!;
    expect(noShow).toMatchObject({ amount: 75000, status: PaymentStatus.PENDING, notes: NO_SHOW_CHARGE_NOTE });
    const attended = (await useCase.execute("s1", true)).charge!;
    expect(attended.id).toBe(noShow.id);
    expect(attended).toMatchObject({ amount: 150000, notes: "" });
    expect(r.payments.size).toBe(1);
  });

  it("does not charge no-shows at 0%", async () => {
    const r = repos();
    r.patients.set("ana", patient("ana", PaymentFrequency.PER_SESSION, 150000));
    r.sessions.set("s1", session("s1", "ana"));
    const { charge } = await new MarkSessionAttendance(r.sessionRepo, r.paymentRepo, r.patientRepo, clinicWith(0)).execute("s1", false);
    expect(charge).toBeNull();
  });
});

describe("GetPatientBalance", () => {
  it("sums charged, paid, pending and overdue (pending older than 30 days)", async () => {
    const r = repos();
    const base = { patientId: "ana", sessionId: null, frequency: PaymentFrequency.PER_SESSION, invoiceStatus: InvoiceStatus.PENDING, method: null, receiptNumber: null, notes: "", periodStart: null, periodEnd: null, paidAt: null, createdAt: new Date(), updatedAt: new Date() };
    const now = new Date(2026, 10, 11);
    r.payments.set("a", { ...base, id: "a", amount: 100, status: PaymentStatus.PAID, date: new Date(2026, 9, 1) });
    r.payments.set("b", { ...base, id: "b", amount: 200, status: PaymentStatus.PENDING, date: new Date(2026, 9, 1) });
    r.payments.set("c", { ...base, id: "c", amount: 300, status: PaymentStatus.PENDING, date: new Date(2026, 10, 5) });
    r.payments.set("x", { ...base, id: "x", patientId: "other", amount: 999, status: PaymentStatus.PENDING, date: new Date(2026, 9, 1) });

    const balance = await new GetPatientBalance(r.paymentRepo).execute("ana", now);
    expect(balance).toEqual({ charged: 600, paid: 100, pending: 500, overdue: 200 });
  });
});

describe("SetSessionStatus after attendance", () => {
  it("removing an attended session deletes its unpaid charge", async () => {
    const r = repos();
    r.patients.set("ana", patient("ana", PaymentFrequency.PER_SESSION, 150000));
    r.sessions.set("s1", session("s1", "ana"));
    await new MarkSessionAttendance(r.sessionRepo, r.paymentRepo, r.patientRepo).execute("s1", true);
    expect(r.payments.size).toBe(1);

    await new SetSessionStatus(r.sessionRepo, r.paymentRepo).execute("s1", SessionStatus.CANCELLED);
    expect(r.sessions.get("s1")?.status).toBe(SessionStatus.CANCELLED);
    expect(r.payments.size).toBe(0);
  });

  it("keeps a charge that was already paid", async () => {
    const r = repos();
    r.patients.set("ana", patient("ana", PaymentFrequency.PER_SESSION, 150000));
    r.sessions.set("s1", session("s1", "ana"));
    const { charge } = await new MarkSessionAttendance(r.sessionRepo, r.paymentRepo, r.patientRepo).execute("s1", true);
    r.payments.set(charge!.id, { ...charge!, status: PaymentStatus.PAID, paidAt: new Date() });

    await new SetSessionStatus(r.sessionRepo, r.paymentRepo).execute("s1", SessionStatus.WAITING_CONFIRMATION);
    expect(r.payments.get(charge!.id)?.status).toBe(PaymentStatus.PAID);
  });

  it("leaves charges alone between booked states", async () => {
    const r = repos();
    r.sessions.set("s1", session("s1", "ana"));
    await new SetSessionStatus(r.sessionRepo, r.paymentRepo).execute("s1", SessionStatus.CANCELLED);
    expect(r.paymentRepo.findByPatientId).not.toHaveBeenCalled();
  });
});
