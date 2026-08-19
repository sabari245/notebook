import { useCallback, useEffect, useRef, useState } from "react";
import type { Note } from "../types/note";
import {
  createNote,
  loadActiveId,
  loadNotes,
  saveActiveId,
  saveNotes,
} from "../utils/storage";
import { sanitizeExtension, sanitizeFilename } from "../utils/filename";

function getInitialState(): { notes: Note[]; activeId: string } {
  const stored = loadNotes();
  if (stored.length > 0) {
    const savedActive = loadActiveId();
    const activeId =
      savedActive && stored.some(n => n.id === savedActive)
        ? savedActive
        : stored[0]!.id;
    return { notes: stored, activeId };
  }
  const note = createNote();
  return { notes: [note], activeId: note.id };
}

export function useNotes() {
  const initial = getInitialState();
  const [notes, setNotes] = useState<Note[]>(initial.notes);
  const [activeId, setActiveId] = useState<string>(initial.activeId);

  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    saveNotes(notes);
  }, [notes]);

  useEffect(() => {
    saveActiveId(activeId);
  }, [activeId]);

  const activeNote = notes.find(n => n.id === activeId) ?? notes[0];

  const updateContent = useCallback((id: string, content: string) => {
    setNotes(prev =>
      prev.map(n =>
        n.id === id ? { ...n, content, updatedAt: Date.now() } : n,
      ),
    );
  }, []);

  const updateFileDetails = useCallback(
    (id: string, filename: string, extension: string) => {
      setNotes(prev =>
        prev.map(n =>
          n.id === id
            ? {
                ...n,
                filename: sanitizeFilename(filename),
                extension: sanitizeExtension(extension),
                updatedAt: Date.now(),
              }
            : n,
        ),
      );
    },
    [],
  );

  const addNote = useCallback(() => {
    const note = createNote();
    setNotes(prev => [note, ...prev]);
    setActiveId(note.id);
    setSearchQuery("");
  }, []);

  const deleteNote = useCallback(
    (id: string) => {
      setNotes(prev => {
        if (prev.length <= 1) {
          const fresh = createNote();
          setActiveId(fresh.id);
          return [fresh];
        }
        const next = prev.filter(n => n.id !== id);
        if (id === activeId) {
          setActiveId(next[0]!.id);
        }
        return next;
      });
    },
    [activeId],
  );

  const filteredNotes = searchQuery.trim()
    ? notes.filter(n => {
        const q = searchQuery.trim().toLowerCase();
        return (
          n.content.toLowerCase().includes(q) ||
          n.filename.toLowerCase().includes(q) ||
          n.extension.toLowerCase().includes(q)
        );
      })
    : notes;

  return {
    notes,
    filteredNotes,
    activeNote,
    activeId,
    setActiveId,
    updateContent,
    updateFileDetails,
    addNote,
    deleteNote,
    searchQuery,
    setSearchQuery,
  };
}

export function useUndoRedo(
  content: string,
  onChange: (value: string) => void,
) {
  const historyRef = useRef<string[]>([content]);
  const indexRef = useRef(0);
  const skipRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const pushHistory = useCallback((value: string) => {
    const history = historyRef.current;
    const index = indexRef.current;
    if (history[index] === value) return;

    const next = history.slice(0, index + 1);
    next.push(value);
    if (next.length > 100) next.shift();
    historyRef.current = next;
    indexRef.current = next.length - 1;
  }, []);

  const handleChange = useCallback(
    (value: string) => {
      onChange(value);
      if (skipRef.current) {
        skipRef.current = false;
        return;
      }
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => pushHistory(value), 300);
    },
    [onChange, pushHistory],
  );

  const undo = useCallback(() => {
    if (indexRef.current <= 0) return;
    indexRef.current -= 1;
    skipRef.current = true;
    onChange(historyRef.current[indexRef.current]!);
  }, [onChange]);

  const redo = useCallback(() => {
    if (indexRef.current >= historyRef.current.length - 1) return;
    indexRef.current += 1;
    skipRef.current = true;
    onChange(historyRef.current[indexRef.current]!);
  }, [onChange]);

  const resetHistory = useCallback((value: string) => {
    historyRef.current = [value];
    indexRef.current = 0;
  }, []);

  return { handleChange, undo, redo, resetHistory };
}
