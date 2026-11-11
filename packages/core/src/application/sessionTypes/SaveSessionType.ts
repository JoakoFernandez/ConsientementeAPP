import { SessionType } from "../../domain/entities/SessionType";
import { SessionTypeRepository } from "../../domain/ports/SessionTypeRepository";
import { newId } from "../../utils/uuid";

export interface SaveSessionTypeInput {
  id?: string;
  name: string;
  duration: number;
  fee: number;
  isOnline: boolean;
  isActive?: boolean;
}

export class SaveSessionType {
  constructor(private readonly repo: SessionTypeRepository) {}

  async execute(input: SaveSessionTypeInput): Promise<SessionType> {
    const name = input.name.trim();
    if (!name) throw new Error("Name is required");
    if (!Number.isInteger(input.duration) || input.duration < 5 || input.duration > 600) throw new Error("Invalid duration");
    if (!(input.fee >= 0)) throw new Error("Invalid fee");
    const existing = input.id ? await this.repo.findById(input.id) : null;
    if (input.id && !existing) throw new Error("Session type not found");
    const now = new Date();
    const type: SessionType = {
      id: existing?.id ?? newId(),
      name,
      duration: input.duration,
      fee: input.fee,
      isOnline: input.isOnline,
      isActive: input.isActive ?? existing?.isActive ?? true,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    await this.repo.save(type);
    return type;
  }
}
