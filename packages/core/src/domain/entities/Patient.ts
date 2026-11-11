import { PaymentFrequency } from "../value-objects/PaymentFrequency";
import { PatientAgeCategory } from "../value-objects/PatientAgeCategory";
import { WeekDay } from "../value-objects/WeekDay";

export interface RegularSchedule {
  weekDay: WeekDay;
  time: string;
}

export interface BankAccount {
  bankName: string;
  alias: string;
  accountNumber: string;
}

export interface Patient {
  id: string;
  dni: string;
  name: string;
  /** WhatsApp / phone; for minors, the guardian's. Free text, see toWhatsAppNumber. */
  phone: string;
  bankAccounts: BankAccount[];
  ageCategory: PatientAgeCategory;
  age: number;
  /** Local "YYYY-MM-DD"; when set, age and ageCategory are derived from it. */
  birthDate: string | null;
  parentsNames: string;
  regularSchedules: RegularSchedule[];
  paymentFrequency: PaymentFrequency;
  paymentAmount: number;
  notes: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}
