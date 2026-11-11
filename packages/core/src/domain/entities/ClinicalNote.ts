import { NoteTemplate } from "../value-objects/NoteTemplate";

/** Confidential progress note. Stored in its own table, encrypted at rest on web. */
export interface ClinicalNote {
  id: string;
  patientId: string;
  /** Session the note documents, if any. */
  sessionId: string | null;
  date: Date;
  template: NoteTemplate;
  content: string;
  createdAt: Date;
  updatedAt: Date;
}
