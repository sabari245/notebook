import type { NoteRow, PagesContext } from "../../../_lib/types";
import {
  getLatestVersion,
  insertVersionSnapshot,
  isSameSnapshot,
  listNoteVersions,
} from "../../../_lib/versions";

export async function onRequestGet(
  context: PagesContext<{ id: string }>,
): Promise<Response> {
  const { env, params } = context;
  const id = (params.id ?? "").trim();
  if (!id || id.length > 128) {
    return new Response(JSON.stringify({ error: "invalid_id" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const versions = await listNoteVersions(env.DB, id);
  return new Response(JSON.stringify({ versions }), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "private, no-store",
    },
  });
}

export async function onRequestPost(
  context: PagesContext<{ id: string }>,
): Promise<Response> {
  const { env, params } = context;
  const id = (params.id ?? "").trim();
  if (!id || id.length > 128) {
    return new Response(JSON.stringify({ error: "invalid_id" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const note = await env.DB.prepare(
    `SELECT id, filename, extension, content, createdAt, updatedAt, revision, deleted
     FROM notes
     WHERE id = ? AND deleted = 0`,
  )
    .bind(id)
    .first<NoteRow>();

  if (!note) {
    return new Response(JSON.stringify({ error: "not_found" }), {
      status: 404,
      headers: { "Content-Type": "application/json" },
    });
  }

  const latest = await getLatestVersion(env.DB, id);
  const now = Date.now();
  if (!latest || !isSameSnapshot(latest, note)) {
    await insertVersionSnapshot(env.DB, note, now);
  }

  const versions = await listNoteVersions(env.DB, id);
  return new Response(JSON.stringify({ versions }), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "private, no-store",
    },
  });
}
