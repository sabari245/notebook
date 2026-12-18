import type { NoteRow, PagesContext } from "../../../_lib/types";
import {
  getLatestVersion,
  insertVersionSnapshot,
  isSameSnapshot,
  listNoteVersions,
  type NoteVersionRow,
} from "../../../_lib/versions";

export async function onRequestPost(
  context: PagesContext<{ id: string }>,
): Promise<Response> {
  const { request, env, params } = context;
  const id = (params.id ?? "").trim();
  if (!id || id.length > 128) {
    return new Response(JSON.stringify({ error: "invalid_id" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  let body: { versionId?: unknown };
  try {
    body = (await request.json()) as { versionId?: unknown };
  } catch {
    return new Response(JSON.stringify({ error: "invalid_json" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const versionId = typeof body.versionId === "string" ? body.versionId.trim() : "";
  if (!versionId) {
    return new Response(JSON.stringify({ error: "missing_version_id" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const target = await env.DB.prepare(
    `SELECT id, note_id, revision, filename, extension, content, created_at
     FROM note_versions
     WHERE id = ? AND note_id = ?`,
  )
    .bind(versionId, id)
    .first<NoteVersionRow>();

  if (!target) {
    return new Response(JSON.stringify({ error: "version_not_found" }), {
      status: 404,
      headers: { "Content-Type": "application/json" },
    });
  }

  const current = await env.DB.prepare(
    `SELECT id, filename, extension, content, createdAt, updatedAt, revision, deleted
     FROM notes
     WHERE id = ?`,
  )
    .bind(id)
    .first<NoteRow>();

  const now = Date.now();

  // Safety net: preserve the current state before restoring so a restore is always reversible
  if (current) {
    const latest = await getLatestVersion(env.DB, id);
    if (!latest || !isSameSnapshot(latest, current)) {
      await insertVersionSnapshot(env.DB, current, Math.min(now - 1, current.updatedAt || now - 1));
    }
  }

  await env.DB.prepare(
    `UPDATE notes
     SET filename = ?, extension = ?, content = ?, updatedAt = ?, revision = revision + 1, deleted = 0
     WHERE id = ?`,
  )
    .bind(target.filename, target.extension, target.content, now, id)
    .run();

  const restored = await env.DB.prepare(
    `SELECT id, filename, extension, content, createdAt, updatedAt, revision
     FROM notes
     WHERE id = ?`,
  )
    .bind(id)
    .first<Omit<NoteRow, "deleted">>();

  if (restored) {
    await insertVersionSnapshot(env.DB, restored, now);
  }

  const versions = await listNoteVersions(env.DB, id);
  return new Response(JSON.stringify({ note: restored, versions }), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "private, no-store",
    },
  });
}
