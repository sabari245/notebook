import type { Note, NoteVersion, SessionMeta } from "../types/note";

let redirectingToLogin = false;

function handleUnauthorized(): void {
  if (redirectingToLogin) return;
  redirectingToLogin = true;
  const next = `${window.location.pathname}${window.location.search}`;
  const target =
    next && next !== "/"
      ? `/auth/login?next=${encodeURIComponent(next)}`
      : "/auth/login";
  window.location.assign(target);
}

export async function fetchNotesRemote(): Promise<Note[]> {
  const res = await fetch("/api/notes", {
    method: "GET",
    credentials: "same-origin",
    cache: "no-store",
  });

  if (res.status === 401) {
    handleUnauthorized();
    throw new Error("unauthorized");
  }
  if (!res.ok) {
    throw new Error(`Failed to fetch notes: ${res.status}`);
  }

  const data = (await res.json()) as { notes?: Note[] };
  return Array.isArray(data.notes) ? data.notes : [];
}

export async function saveNoteRemote(
  note: Note,
  options?: { keepalive?: boolean },
): Promise<Note> {
  const res = await fetch(`/api/notes/${encodeURIComponent(note.id)}`, {
    method: "PUT",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      filename: note.filename,
      extension: note.extension,
      content: note.content,
      createdAt: note.createdAt,
      updatedAt: note.updatedAt,
    }),
    keepalive: options?.keepalive,
  });

  if (res.status === 401) {
    handleUnauthorized();
    throw new Error("unauthorized");
  }
  if (!res.ok) {
    throw new Error(`Failed to save note: ${res.status}`);
  }

  const data = (await res.json()) as { note?: Note };
  return data.note ?? note;
}

export async function deleteNoteRemote(id: string): Promise<void> {
  const res = await fetch(`/api/notes/${encodeURIComponent(id)}`, {
    method: "DELETE",
    credentials: "same-origin",
  });

  if (res.status === 401) {
    handleUnauthorized();
    throw new Error("unauthorized");
  }
  if (!res.ok) {
    throw new Error(`Failed to delete note: ${res.status}`);
  }
}

export async function fetchNoteVersions(noteId: string): Promise<NoteVersion[]> {
  const res = await fetch(`/api/notes/${encodeURIComponent(noteId)}/versions`, {
    method: "GET",
    credentials: "same-origin",
    cache: "no-store",
  });
  if (res.status === 401) {
    handleUnauthorized();
    throw new Error("unauthorized");
  }
  if (!res.ok) {
    throw new Error(`Failed to fetch versions: ${res.status}`);
  }
  const data = (await res.json()) as { versions?: NoteVersion[] };
  return Array.isArray(data.versions) ? data.versions : [];
}

export async function createNoteVersionSnapshot(
  noteId: string,
): Promise<NoteVersion[]> {
  const res = await fetch(`/api/notes/${encodeURIComponent(noteId)}/versions`, {
    method: "POST",
    credentials: "same-origin",
  });
  if (res.status === 401) {
    handleUnauthorized();
    throw new Error("unauthorized");
  }
  if (!res.ok) {
    throw new Error(`Failed to save snapshot: ${res.status}`);
  }
  const data = (await res.json()) as { versions?: NoteVersion[] };
  return Array.isArray(data.versions) ? data.versions : [];
}

export async function restoreNoteVersion(
  noteId: string,
  versionId: string,
): Promise<{ note: Note; versions: NoteVersion[] }> {
  const res = await fetch(`/api/notes/${encodeURIComponent(noteId)}/restore`, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ versionId }),
  });
  if (res.status === 401) {
    handleUnauthorized();
    throw new Error("unauthorized");
  }
  if (!res.ok) {
    throw new Error(`Failed to restore version: ${res.status}`);
  }
  const data = (await res.json()) as { note: Note; versions: NoteVersion[] };
  return data;
}

export async function fetchSessionMeta(): Promise<SessionMeta | null> {
  try {
    const res = await fetch("/api/session", {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
    });
    if (!res.ok) return null;
    return (await res.json()) as SessionMeta;
  } catch {
    return null;
  }
}

export async function logoutSession(): Promise<void> {
  try {
    const res = await fetch("/auth/logout", {
      method: "POST",
      credentials: "same-origin",
    });
    if (res.ok) {
      const data = (await res.json()) as { logoutUrl?: string };
      window.location.assign(data.logoutUrl ?? "/cdn-cgi/access/logout");
      return;
    }
  } catch {
    // Fall through to GET logout
  }
  window.location.assign("/auth/logout");
}
