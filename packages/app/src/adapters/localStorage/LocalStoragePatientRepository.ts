import { Patient, PatientRepository, PatientFilters, RegularSchedule, BankAccount } from "@consientemente/core";
import { readRows, writeRows } from "./storage";

const TABLE = "patients";

interface PatientRow {
  id: string;
  dni: string;
  name: string;
  phone?: string;
  bankAccounts: string | null;
  bankAccount?: string | null;
  ageCategory: string;
  age: number;
  birthDate?: string | null;
  parentsNames: string;
  regularSchedules: string | null;
  regularWeekDay?: string | null;
  regularTime?: string | null;
  paymentFrequency: string;
  paymentAmount: number;
  notes: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export class LocalStoragePatientRepository implements PatientRepository {
  async findById(id: string): Promise<Patient | null> {
    const row = readRows<PatientRow>(TABLE).find((r) => r.id === id);
    return row ? this.toDomain(row) : null;
  }

  async findAll(filters?: PatientFilters): Promise<Patient[]> {
    let rows = readRows<PatientRow>(TABLE).filter((r) => r.isActive);
    if (filters?.search) {
      const q = filters.search.toLowerCase();
      rows = rows.filter((r) => r.name.toLowerCase().includes(q) || r.dni.toLowerCase().includes(q));
    }
    rows.sort((a, b) => a.name.localeCompare(b.name));
    return rows.map((r) => this.toDomain(r));
  }

  async save(patient: Patient): Promise<void> {
    const rows = readRows<PatientRow>(TABLE);
    const idx = rows.findIndex((r) => r.id === patient.id);
    const row: PatientRow = {
      id: patient.id,
      dni: patient.dni,
      name: patient.name,
      phone: patient.phone,
      bankAccounts: JSON.stringify(patient.bankAccounts),
      ageCategory: patient.ageCategory,
      age: patient.age,
      birthDate: patient.birthDate,
      parentsNames: patient.parentsNames,
      regularSchedules: JSON.stringify(patient.regularSchedules),
      paymentFrequency: patient.paymentFrequency,
      paymentAmount: patient.paymentAmount,
      notes: patient.notes,
      isActive: patient.isActive,
      createdAt: patient.createdAt.toISOString(),
      updatedAt: patient.updatedAt.toISOString(),
    };
    if (idx >= 0) rows[idx] = row;
    else rows.push(row);
    writeRows(TABLE, rows);
  }

  async delete(id: string): Promise<void> {
    const rows = readRows<PatientRow>(TABLE).map((r) =>
      r.id === id ? { ...r, isActive: false, updatedAt: new Date().toISOString() } : r
    );
    writeRows(TABLE, rows);
  }

  private parseSchedules(row: PatientRow): RegularSchedule[] {
    if (row.regularSchedules) {
      try {
        const parsed = JSON.parse(row.regularSchedules);
        if (Array.isArray(parsed)) return parsed;
      } catch {
        /* fall through to legacy */
      }
    }
    if (row.regularWeekDay && row.regularTime) {
      return [{ weekDay: row.regularWeekDay as any, time: row.regularTime }];
    }
    return [];
  }

  private parseBankAccounts(row: PatientRow): BankAccount[] {
    if (row.bankAccounts) {
      try {
        const parsed = JSON.parse(row.bankAccounts);
        if (Array.isArray(parsed)) return parsed;
      } catch {
        /* fall through to legacy */
      }
    }
    if (row.bankAccount) {
      return [{ bankName: "", alias: "", accountNumber: row.bankAccount }];
    }
    return [];
  }

  private toDomain(row: PatientRow): Patient {
    return {
      id: row.id,
      dni: row.dni,
      name: row.name,
      phone: row.phone ?? "",
      bankAccounts: this.parseBankAccounts(row),
      ageCategory: row.ageCategory as any,
      age: row.age,
      birthDate: row.birthDate ?? null,
      parentsNames: row.parentsNames,
      regularSchedules: this.parseSchedules(row),
      paymentFrequency: row.paymentFrequency as any,
      paymentAmount: row.paymentAmount,
      notes: row.notes,
      isActive: row.isActive,
      createdAt: new Date(row.createdAt),
      updatedAt: new Date(row.updatedAt),
    };
  }
}