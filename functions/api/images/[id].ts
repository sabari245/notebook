import type { PagesContext } from "../../_lib/types";

function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function onRequestGet(
  context: PagesContext<{ id: string }>,
): Promise<Response> {
  const { env, params } = context;
  const id = (params.id ?? "").trim();
  if (!id || id.length > 128) {
    return new Response("Not found", { status: 404 });
  }

  const row = await env.DB.prepare(
    `SELECT mime_type, data_base64 FROM note_images WHERE id = ?`,
  )
    .bind(id)
    .first<{ mime_type: string; data_base64: string }>();

  if (!row) {
    return new Response("Not found", { status: 404 });
  }

  const bytes = base64ToBytes(row.data_base64);

  return new Response(bytes, {
    status: 200,
    headers: {
      "Content-Type": row.mime_type,
      "Cache-Control": "private, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
