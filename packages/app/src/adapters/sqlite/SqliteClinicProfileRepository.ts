import { ClinicProfile, ClinicProfileRepository, CLINIC_PROFILE_DEFAULTS } from "@consientemente/core";
import { getDatabase } from "./database";

const COLUMNS = [
  "id", "clinicName", "psychologistName", "ruc", "address", "phone", "nextReceiptNumber",
  "noShowFeePercent", "defaultVideoLink", "reminderTemplate", "createdAt", "updatedAt",
];

export class SqliteClinicProfileRepository implements ClinicProfileRepository {
  async get(): Promise<ClinicProfile | null> {
    const db = await getDatabase();
    const row: any = await db.getFirstAsync("SELECT * FROM clinic_profile LIMIT 1");
    return row ? this.toDomain(row) : null;
  }

  async save(profile: ClinicProfile): Promise<void> {
    const db = await getDatabase();
    const updates = COLUMNS.filter((c) => c !== "id" && c !== "createdAt").map((c) => `${c} = excluded.${c}`).join(", ");
    await db.runAsync(
      `INSERT INTO clinic_profile (${COLUMNS.join(", ")}) VALUES (${COLUMNS.map(() => "?").join(", ")})
       ON CONFLICT(id) DO UPDATE SET ${updates}`,
      profile.id,
      profile.clinicName,
      profile.psychologistName,
      profile.ruc,
      profile.address,
      profile.phone,
      profile.nextReceiptNumber,
      profile.noShowFeePercent,
      profile.defaultVideoLink,
      profile.reminderTemplate,
      profile.createdAt.toISOString(),
      profile.updatedAt.toISOString()
    );
  }

  private toDomain(row: any): ClinicProfile {
    return {
      ...CLINIC_PROFILE_DEFAULTS,
      id: row.id,
      clinicName: row.clinicName,
      psychologistName: row.psychologistName,
      ruc: row.ruc ?? "",
      address: row.address ?? "",
      phone: row.phone ?? "",
      nextReceiptNumber: row.nextReceiptNumber ?? 1,
      noShowFeePercent: row.noShowFeePercent ?? 0,
      defaultVideoLink: row.defaultVideoLink ?? "",
      reminderTemplate: row.reminderTemplate ?? "",
      createdAt: new Date(row.createdAt),
      updatedAt: new Date(row.updatedAt),
    };
  }
}
