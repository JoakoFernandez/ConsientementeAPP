import { SessionType } from "../entities/SessionType";

export interface SessionTypeRepository {
  findAll(): Promise<SessionType[]>;
  findById(id: string): Promise<SessionType | null>;
  save(type: SessionType): Promise<void>;
}
