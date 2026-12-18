import type { NoteRow, PagesContext } from "../_lib/types";

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { env } = context;
  const { results } = await env.DB.prepare(
    `SELECT id, filename, extension, content, createdAt, updatedAt, revision
     FROM notes
     WHERE deleted = 0
     ORDER BY updatedAt DESC`,
  ).all<Omit<NoteRow, "deleted">>();

  return new Response(JSON.stringify({ notes: results }), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "private, no-store",
    },
  });
}
