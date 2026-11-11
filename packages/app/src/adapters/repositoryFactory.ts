import { Platform } from "react-native";
import {
  PatientRepository,
  SessionRepository,
  PaymentRepository,
  ClinicProfileRepository,
  CalendarExceptionRepository,
  BackupPort,
  ClinicalNoteRepository,
  SessionTypeRepository,
} from "@consientemente/core";
import { SqlitePatientRepository } from "./sqlite/SqlitePatientRepository";
import { SqliteSessionRepository } from "./sqlite/SqliteSessionRepository";
import { SqlitePaymentRepository } from "./sqlite/SqlitePaymentRepository";
import { SqliteClinicProfileRepository } from "./sqlite/SqliteClinicProfileRepository";
import { LocalStoragePatientRepository } from "./localStorage/LocalStoragePatientRepository";
import { LocalStorageSessionRepository } from "./localStorage/LocalStorageSessionRepository";
import { LocalStoragePaymentRepository } from "./localStorage/LocalStoragePaymentRepository";
import { LocalStorageClinicProfileRepository } from "./localStorage/LocalStorageClinicProfileRepository";
import { SqliteCalendarExceptionRepository } from "./sqlite/SqliteCalendarExceptionRepository";
import { LocalStorageCalendarExceptionRepository } from "./localStorage/LocalStorageCalendarExceptionRepository";
import { LocalStorageBackupAdapter } from "./localStorage/LocalStorageBackupAdapter";
import { LocalStorageClinicalNoteRepository } from "./localStorage/LocalStorageClinicalNoteRepository";
import { SqliteClinicalNoteRepository } from "./sqlite/SqliteClinicalNoteRepository";
import { LocalStorageSessionTypeRepository } from "./localStorage/LocalStorageSessionTypeRepository";
import { SqliteSessionTypeRepository } from "./sqlite/SqliteSessionTypeRepository";

export const isWeb = Platform.OS === "web";

export function createPatientRepository(): PatientRepository {
  return isWeb ? new LocalStoragePatientRepository() : new SqlitePatientRepository();
}

export function createSessionRepository(): SessionRepository {
  return isWeb ? new LocalStorageSessionRepository() : new SqliteSessionRepository();
}

export function createPaymentRepository(): PaymentRepository {
  return isWeb ? new LocalStoragePaymentRepository() : new SqlitePaymentRepository();
}

export function createClinicProfileRepository(): ClinicProfileRepository {
  return isWeb ? new LocalStorageClinicProfileRepository() : new SqliteClinicProfileRepository();
}

export function createClinicalNoteRepository(): ClinicalNoteRepository {
  return isWeb ? new LocalStorageClinicalNoteRepository() : new SqliteClinicalNoteRepository();
}

export function createSessionTypeRepository(): SessionTypeRepository {
  return isWeb ? new LocalStorageSessionTypeRepository() : new SqliteSessionTypeRepository();
}

export function createCalendarExceptionRepository(): CalendarExceptionRepository {
  return isWeb ? new LocalStorageCalendarExceptionRepository() : new SqliteCalendarExceptionRepository();
}

/** Backups are web-only for now (native lacks WebCrypto and a file picker); null on native. */
export function createBackupPort(): BackupPort | null {
  return isWeb ? new LocalStorageBackupAdapter() : null;
}
