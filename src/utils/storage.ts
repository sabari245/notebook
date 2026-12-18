import type { Note } from "../types/note";
import {
  DEFAULT_NOTE_TITLE,
  noteFilename,
  sanitizeExtension,
  sanitizeFilename,
} from "./filename";

const STORAGE_KEY = "notepad-notes";
const ACTIVE_KEY = "notepad-active-id";

function normalizeNote(
  note: Partial<Note> & Pick<Note, "id" | "content" | "createdAt" | "updatedAt">,
): Note {
  return {
    id: note.id,
    filename: note.filename?.trim()
      ? sanitizeFilename(note.filename)
      : noteFilename({ content: note.content }),
    extension: note.extension ? sanitizeExtension(note.extension) : "md",
    content: note.content,
    createdAt: note.createdAt,
    updatedAt: note.updatedAt,
    revision: note.revision,
  };
}

export function loadNotes(): Note[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Partial<Note>[];
    if (!Array.isArray(parsed)) return [];
    return parsed.map(n =>
      normalizeNote({
        id: n.id!,
        filename: n.filename,
        extension: n.extension,
        content: n.content ?? "",
        createdAt: n.createdAt ?? Date.now(),
        updatedAt: n.updatedAt ?? Date.now(),
        revision: n.revision,
      }),
    );
  } catch {
    return [];
  }
}

export function saveNotes(notes: Note[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(notes));
}

export function loadActiveId(): string | null {
  return localStorage.getItem(ACTIVE_KEY);
}

export function saveActiveId(id: string): void {
  localStorage.setItem(ACTIVE_KEY, id);
}

export function createNote(): Note {
  const now = Date.now();
  return {
    id: crypto.randomUUID(),
    filename: DEFAULT_NOTE_TITLE,
    extension: "md",
    content: "",
    createdAt: now,
    updatedAt: now,
  };
}
