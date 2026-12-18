import type { D1Database, NoteRow } from "./types";

export interface NoteVersionRow {
  id: string;
  note_id: string;
  revision: number;
  filename: string;
  extension: string;
  content: string;
  created_at: number;
}

export const AUTO_VERSION_INTERVAL_MS = 30 * 1000; // 30 seconds
export const AUTO_VERSION_CHAR_DELTA = 80;
export const MAX_VERSIONS_PER_NOTE = 200;

export async function getLatestVersion(
  db: D1Database,
  noteId: string,
): Promise<NoteVersionRow | null> {
  return db
    .prepare(
      `SELECT id, note_id, revision, filename, extension, content, created_at
       FROM note_versions
       WHERE note_id = ?
       ORDER BY created_at DESC, revision DESC
       LIMIT 1`,
    )
    .bind(noteId)
    .first<NoteVersionRow>();
}

export async function insertVersionSnapshot(
  db: D1Database,
  note: Pick<NoteRow, "id" | "revision" | "filename" | "extension" | "content">,
  createdAt: number,
): Promise<NoteVersionRow> {
  const versionId = crypto.randomUUID();
  await db
    .prepare(
      `INSERT INTO note_versions (id, note_id, revision, filename, extension, content, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      versionId,
      note.id,
      note.revision,
      note.filename,
      note.extension,
      note.content,
      createdAt,
    )
    .run();

  // Keep the most recent MAX_VERSIONS_PER_NOTE snapshots per note
  await db
    .prepare(
      `DELETE FROM note_versions
       WHERE note_id = ?
         AND id NOT IN (
           SELECT id FROM note_versions
           WHERE note_id = ?
           ORDER BY created_at DESC, revision DESC
           LIMIT ?
         )`,
    )
    .bind(note.id, note.id, MAX_VERSIONS_PER_NOTE)
    .run();

  return {
    id: versionId,
    note_id: note.id,
    revision: note.revision,
    filename: note.filename,
    extension: note.extension,
    content: note.content,
    created_at: createdAt,
  };
}

export function isSameSnapshot(
  a: Pick<NoteRow, "filename" | "extension" | "content">,
  b: Pick<NoteRow, "filename" | "extension" | "content">,
): boolean {
  return (
    a.filename === b.filename &&
    a.extension === b.extension &&
    a.content === b.content
  );
}

export async function listNoteVersions(
  db: D1Database,
  noteId: string,
): Promise<
  Array<{
    id: string;
    noteId: string;
    revision: number;
    filename: string;
    extension: string;
    content: string;
    createdAt: number;
  }>
> {
  const { results } = await db
    .prepare(
      `SELECT id, note_id, revision, filename, extension, content, created_at
       FROM note_versions
       WHERE note_id = ?
       ORDER BY created_at DESC, revision DESC
       LIMIT ?`,
    )
    .bind(noteId, MAX_VERSIONS_PER_NOTE)
    .all<NoteVersionRow>();

  return results.map(r => ({
    id: r.id,
    noteId: r.note_id,
    revision: r.revision,
    filename: r.filename,
    extension: r.extension,
    content: r.content,
    createdAt: r.created_at,
  }));
}
