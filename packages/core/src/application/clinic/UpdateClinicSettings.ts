import { ClinicProfile } from "../../domain/entities/ClinicProfile";
import { ClinicProfileRepository } from "../../domain/ports/ClinicProfileRepository";

export type ClinicSettingsInput = Partial<
  Pick<ClinicProfile, "ruc" | "address" | "phone" | "noShowFeePercent" | "defaultVideoLink" | "reminderTemplate">
>;

/** Updates practice settings without touching the name or the receipt counter. */
export class UpdateClinicSettings {
  constructor(private readonly repo: ClinicProfileRepository) {}

  async execute(input: ClinicSettingsInput): Promise<ClinicProfile> {
    const existing = await this.repo.get();
    if (!existing) throw new Error("Clinic profile not found");
    const percent = input.noShowFeePercent ?? existing.noShowFeePercent;
    if (!(percent >= 0 && percent <= 100)) throw new Error("No-show fee must be between 0 and 100%");
    const trimmed = Object.fromEntries(
      Object.entries(input).map(([k, v]) => [k, typeof v === "string" ? v.trim() : v])
    ) as ClinicSettingsInput;
    const updated: ClinicProfile = { ...existing, ...trimmed, noShowFeePercent: percent, updatedAt: new Date() };
    await this.repo.save(updated);
    return updated;
  }
}
