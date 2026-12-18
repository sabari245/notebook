import type { NoteRow, PagesContext } from "../../_lib/types";

function sanitizeFilename(raw: unknown): string {
  if (typeof raw !== "string") return "Untitled note";
  return (
    raw
      .trim()
      .replace(/\.txt$/i, "")
      .replace(/[<>:"/\\|?*]/g, "")
      .slice(0, 100) || "Untitled note"
  );
}

function sanitizeExtension(raw: unknown): string {
  if (typeof raw !== "string") return "txt";
  const clean = raw
    .trim()
    .replace(/^\.+/, "")
    .replace(/[^a-zA-Z0-9]/g, "")
    .slice(0, 10);
  return clean || "txt";
}

export async function onRequestPut(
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

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return new Response(JSON.stringify({ error: "invalid_json" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const now = Date.now();
  const filename = sanitizeFilename(body.filename);
  const extension = sanitizeExtension(body.extension);
  const content = typeof body.content === "string" ? body.content : "";
  const createdAt =
    typeof body.createdAt === "number" && Number.isFinite(body.createdAt)
      ? Math.trunc(body.createdAt)
      : now;
  const updatedAt =
    typeof body.updatedAt === "number" && Number.isFinite(body.updatedAt)
      ? Math.trunc(body.updatedAt)
      : now;

  await env.DB.prepare(
    `INSERT INTO notes (id, filename, extension, content, createdAt, updatedAt, revision, deleted)
     VALUES (?, ?, ?, ?, ?, ?, 1, 0)
     ON CONFLICT(id) DO UPDATE SET
       filename = excluded.filename,
       extension = excluded.extension,
       content = excluded.content,
       updatedAt = excluded.updatedAt,
       revision = notes.revision + 1,
       deleted = 0`,
  )
    .bind(id, filename, extension, content, createdAt, updatedAt)
    .run();

  const saved = await env.DB.prepare(
    `SELECT id, filename, extension, content, createdAt, updatedAt, revision
     FROM notes
     WHERE id = ?`,
  )
    .bind(id)
    .first<Omit<NoteRow, "deleted">>();

  return new Response(JSON.stringify({ note: saved }), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "private, no-store",
    },
  });
}

export async function onRequestDelete(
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

  const now = Date.now();
  await env.DB.prepare(
    `UPDATE notes
     SET deleted = 1, updatedAt = ?, revision = revision + 1
     WHERE id = ?`,
  )
    .bind(now, id)
    .run();

  return new Response(JSON.stringify({ ok: true, id }), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "private, no-store",
    },
  });
}
