import { SessionType } from "../../domain/entities/SessionType";
import { SessionTypeRepository } from "../../domain/ports/SessionTypeRepository";

export class ListSessionTypes {
  constructor(private readonly repo: SessionTypeRepository) {}

  /** Active types first, then by name. Deactivated ones are kept for old sessions that reference them. */
  async execute(): Promise<SessionType[]> {
    const all = await this.repo.findAll();
    return all.sort((a, b) => Number(b.isActive) - Number(a.isActive) || a.createdAt.getTime() - b.createdAt.getTime());
  }
}
