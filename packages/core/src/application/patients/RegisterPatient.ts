import { Patient, RegularSchedule, BankAccount } from "../../domain/entities/Patient";
import { PatientRepository } from "../../domain/ports/PatientRepository";
import { PatientAgeCategory } from "../../domain/value-objects/PatientAgeCategory";
import { PaymentFrequency } from "../../domain/value-objects/PaymentFrequency";
import { newId } from "../../utils/uuid";
import { ageOn, ageCategoryFor } from "../../domain/services/age";

export class RegisterPatient {
  constructor(private readonly patientRepo: PatientRepository) {}

  async execute(input: RegisterPatientInput): Promise<Patient> {
    const birthDate = input.birthDate ?? null;
    const derivedAge = birthDate ? ageOn(birthDate, new Date()) : null;
    if (birthDate && derivedAge === null) throw new Error("Invalid birth date");
    const patient: Patient = {
      id: newId(),
      dni: input.dni,
      name: input.name,
      phone: input.phone ?? "",
      bankAccounts: input.bankAccounts ?? [],
      ageCategory: derivedAge !== null ? ageCategoryFor(derivedAge) : input.ageCategory,
      age: derivedAge ?? input.age,
      birthDate,
      parentsNames: input.parentsNames,
      regularSchedules: input.regularSchedules ?? [],
      paymentFrequency: input.paymentFrequency,
      paymentAmount: input.paymentAmount,
      notes: input.notes,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    await this.patientRepo.save(patient);
    return patient;
  }
}

export interface RegisterPatientInput {
  dni: string;
  name: string;
  phone?: string;
  bankAccounts: BankAccount[];
  ageCategory: PatientAgeCategory;
  age: number;
  birthDate?: string | null;
  parentsNames: string;
  regularSchedules: RegularSchedule[];
  paymentFrequency: PaymentFrequency;
  paymentAmount: number;
  notes: string;
}
