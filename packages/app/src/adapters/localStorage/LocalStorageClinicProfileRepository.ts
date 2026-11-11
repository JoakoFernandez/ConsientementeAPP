import { ClinicProfile, ClinicProfileRepository, CLINIC_PROFILE_DEFAULTS } from "@consientemente/core";
import { readRows, writeRows } from "./storage";

const TABLE = "clinic_profile";

type ClinicRow = Omit<ClinicProfile, "createdAt" | "updatedAt"> & { createdAt: string; updatedAt: string };

export class LocalStorageClinicProfileRepository implements ClinicProfileRepository {
  async get(): Promise<ClinicProfile | null> {
    const row = readRows<Partial<ClinicRow>>(TABLE)[0];
    return row ? this.toDomain(row) : null;
  }

  async save(profile: ClinicProfile): Promise<void> {
    const row: ClinicRow = {
      ...profile,
      createdAt: profile.createdAt.toISOString(),
      updatedAt: profile.updatedAt.toISOString(),
    };
    writeRows(TABLE, [row]);
  }

  // Rows saved by older versions lack the newer settings: fill them with defaults.
  private toDomain(row: Partial<ClinicRow>): ClinicProfile {
    return {
      ...CLINIC_PROFILE_DEFAULTS,
      ...row,
      id: row.id!,
      clinicName: row.clinicName ?? "",
      psychologistName: row.psychologistName ?? "",
      createdAt: new Date(row.createdAt!),
      updatedAt: new Date(row.updatedAt!),
    };
  }
}
