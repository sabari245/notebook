export interface Note {
  id: string;
  filename: string;
  extension: string;
  content: string;
  createdAt: number;
  updatedAt: number;
  revision?: number;
}

export interface NoteVersion {
  id: string;
  noteId: string;
  revision: number;
  filename: string;
  extension: string;
  content: string;
  createdAt: number;
}

export interface SessionMeta {
  email: string | null;
  createdAt: number | null;
  lastSeenAt: number | null;
  expiresAt: number | null;
  ttlDays: number;
}

export type SyncState = "loading" | "synced" | "saving" | "offline";

export type DateGroupLabel =
  | "Today"
  | "Yesterday"
  | "This Week"
  | "This Month"
  | "Older";

export interface GroupedNotes {
  label: DateGroupLabel | string;
  notes: Note[];
}
