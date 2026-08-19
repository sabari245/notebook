export interface Note {
  id: string;
  filename: string;
  extension: string;
  content: string;
  createdAt: number;
  updatedAt: number;
}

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
