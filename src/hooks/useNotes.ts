import { useCallback, useEffect, useRef, useState } from "react";
import type { Note, SyncState } from "../types/note";
import {
  createNote,
  loadActiveId,
  loadNotes,
  saveActiveId,
  saveNotes,
} from "../utils/storage";
import {
  DEFAULT_NOTE_TITLE,
  deriveTitleFromContent,
  sanitizeExtension,
  sanitizeFilename,
} from "../utils/filename";
import {
  deleteNoteRemote,
  fetchNotesRemote,
  saveNoteRemote,
} from "../utils/api";

const SAVE_DEBOUNCE_MS = 500;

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
  return { notes: [], activeId: "" };
}

export function useNotes() {
  const initial = getInitialState();
  const [notes, setNotes] = useState<Note[]>(initial.notes);
  const [activeId, setActiveId] = useState<string>(initial.activeId);
  const [searchQuery, setSearchQuery] = useState("");
  const [syncState, setSyncState] = useState<SyncState>("loading");

  const saveTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(
    new Map(),
  );
  const pendingNotesRef = useRef<Map<string, Note>>(new Map());
  const inFlightSavesRef = useRef(0);
  const activeIdRef = useRef(activeId);
  activeIdRef.current = activeId;

  const persistNoteNow = useCallback(
    async (note: Note, options?: { keepalive?: boolean }) => {
      pendingNotesRef.current.delete(note.id);
      const existingTimer = saveTimersRef.current.get(note.id);
      if (existingTimer) {
        clearTimeout(existingTimer);
        saveTimersRef.current.delete(note.id);
      }

      inFlightSavesRef.current += 1;
      setSyncState("saving");
      try {
        const saved = await saveNoteRemote(note, options);
        setNotes(prev =>
          prev.map(n =>
            n.id === saved.id && n.updatedAt <= saved.updatedAt
              ? { ...n, revision: saved.revision }
              : n,
          ),
        );
      } catch (err) {
        if ((err as Error)?.message !== "unauthorized") {
          setSyncState("offline");
        }
        return;
      } finally {
        inFlightSavesRef.current = Math.max(0, inFlightSavesRef.current - 1);
      }

      if (inFlightSavesRef.current === 0 && pendingNotesRef.current.size === 0) {
        setSyncState("synced");
      }
    },
    [],
  );

  const scheduleRemoteSave = useCallback(
    (note: Note) => {
      pendingNotesRef.current.set(note.id, note);
      setSyncState("saving");

      const existing = saveTimersRef.current.get(note.id);
      if (existing) clearTimeout(existing);

      const timer = setTimeout(() => {
        saveTimersRef.current.delete(note.id);
        const latest = pendingNotesRef.current.get(note.id);
        if (latest) {
          void persistNoteNow(latest);
        }
      }, SAVE_DEBOUNCE_MS);

      saveTimersRef.current.set(note.id, timer);
    },
    [persistNoteNow],
  );

  const flushPendingSaves = useCallback(
    async (keepalive = false) => {
      const entries = Array.from(pendingNotesRef.current.values());
      if (entries.length === 0) return;
      await Promise.all(
        entries.map(note => persistNoteNow(note, { keepalive })),
      );
    },
    [persistNoteNow],
  );

  const applyRestoredNote = useCallback((restored: Note) => {
    const existingTimer = saveTimersRef.current.get(restored.id);
    if (existingTimer) {
      clearTimeout(existingTimer);
      saveTimersRef.current.delete(restored.id);
    }
    pendingNotesRef.current.delete(restored.id);
    setNotes(prev => {
      const next = prev.map(n => (n.id === restored.id ? restored : n));
      return next.sort((a, b) => b.updatedAt - a.updatedAt);
    });
    setActiveId(restored.id);
    setSyncState("synced");
  }, []);

  const syncFromServer = useCallback(
    async (isInitial: boolean) => {
      try {
        const remoteNotes = await fetchNotesRemote();
        if (remoteNotes.length === 0) {
          if (isInitial) {
            const fresh = createNote();
            setNotes([fresh]);
            setActiveId(fresh.id);
            void persistNoteNow(fresh);
          }
          setSyncState("synced");
          return;
        }

        const pending = pendingNotesRef.current;
        const mergedMap = new Map<string, Note>();
        for (const remote of remoteNotes) {
          mergedMap.set(remote.id, remote);
        }
        for (const [id, dirty] of pending.entries()) {
          mergedMap.set(id, dirty);
        }
        const merged = Array.from(mergedMap.values()).sort(
          (a, b) => b.updatedAt - a.updatedAt,
        );

        setNotes(merged);
        const preferred = activeIdRef.current || loadActiveId() || "";
        const nextActive = merged.some(n => n.id === preferred)
          ? preferred
          : merged[0]!.id;
        setActiveId(nextActive);

        if (pending.size === 0 && inFlightSavesRef.current === 0) {
          setSyncState("synced");
        }
      } catch (err) {
        if ((err as Error)?.message === "unauthorized") return;
        setSyncState("offline");
        if (isInitial) {
          setNotes(prev => {
            if (prev.length > 0) return prev;
            const fresh = createNote();
            setActiveId(fresh.id);
            return [fresh];
          });
        }
      }
    },
    [persistNoteNow],
  );

  useEffect(() => {
    void syncFromServer(true);
  }, [syncFromServer]);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        flushPendingSaves(true);
      } else if (document.visibilityState === "visible") {
        void syncFromServer(false);
      }
    };
    const onPageHide = () => flushPendingSaves(true);
    const onFocus = () => {
      if (pendingNotesRef.current.size === 0 && inFlightSavesRef.current === 0) {
        void syncFromServer(false);
      }
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("focus", onFocus);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("focus", onFocus);
    };
  }, [flushPendingSaves, syncFromServer]);

  useEffect(() => {
    if (notes.length > 0) {
      saveNotes(notes);
    }
  }, [notes]);

  useEffect(() => {
    if (activeId) {
      saveActiveId(activeId);
    }
  }, [activeId]);

  const activeNote = notes.find(n => n.id === activeId) ?? notes[0];

  const updateContent = useCallback(
    (id: string, content: string) => {
      const updatedAt = Date.now();
      setNotes(prev =>
        prev.map(n => {
          if (n.id !== id) return n;
          const prevDerived = deriveTitleFromContent(n.content);
          const isAutoTitled =
            !n.filename.trim() ||
            n.filename === DEFAULT_NOTE_TITLE ||
            n.filename === prevDerived;
          const nextFilename = isAutoTitled
            ? deriveTitleFromContent(content)
            : n.filename;
          const updated: Note = {
            ...n,
            content,
            filename: nextFilename,
            updatedAt,
          };
          scheduleRemoteSave(updated);
          return updated;
        }),
      );
    },
    [scheduleRemoteSave],
  );

  const updateFileDetails = useCallback(
    (id: string, filename: string, extension: string) => {
      const updatedAt = Date.now();
      setNotes(prev =>
        prev.map(n => {
          if (n.id !== id) return n;
          const trimmed = filename.trim();
          const nextFilename = trimmed
            ? sanitizeFilename(trimmed)
            : deriveTitleFromContent(n.content);
          const updated: Note = {
            ...n,
            filename: nextFilename,
            extension: sanitizeExtension(extension),
            updatedAt,
          };
          scheduleRemoteSave(updated);
          return updated;
        }),
      );
    },
    [scheduleRemoteSave],
  );

  const addNote = useCallback(() => {
    flushPendingSaves(false);
    const note = createNote();
    setNotes(prev => [note, ...prev]);
    setActiveId(note.id);
    setSearchQuery("");
    void persistNoteNow(note);
  }, [flushPendingSaves, persistNoteNow]);

  const deleteNote = useCallback(
    (id: string) => {
      const existingTimer = saveTimersRef.current.get(id);
      if (existingTimer) {
        clearTimeout(existingTimer);
        saveTimersRef.current.delete(id);
      }
      pendingNotesRef.current.delete(id);

      let createdReplacement: Note | null = null;
      setNotes(prev => {
        if (prev.length <= 1) {
          const fresh = createNote();
          createdReplacement = fresh;
          setActiveId(fresh.id);
          return [fresh];
        }
        const next = prev.filter(n => n.id !== id);
        if (id === activeIdRef.current) {
          setActiveId(next[0]!.id);
        }
        return next;
      });

      void deleteNoteRemote(id).catch(err => {
        if ((err as Error)?.message !== "unauthorized") {
          setSyncState("offline");
        }
      });

      if (createdReplacement) {
        void persistNoteNow(createdReplacement);
      }
    },
    [persistNoteNow],
  );

  const selectNote = useCallback(
    (id: string) => {
      flushPendingSaves(false);
      setActiveId(id);
    },
    [flushPendingSaves],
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
    setActiveId: selectNote,
    updateContent,
    updateFileDetails,
    addNote,
    deleteNote,
    searchQuery,
    setSearchQuery,
    syncState,
    flushPendingSaves,
    applyRestoredNote,
  };
}
