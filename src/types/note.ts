export interface Note {
  id: string;
  filename: string;
  extension: string;
  content: string;
  createdAt: number;
  updatedAt: number;
  revision?: number;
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
