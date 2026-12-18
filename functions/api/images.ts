import type { PagesContext } from "../_lib/types";

const MAX_IMAGE_BYTES = 1_400_000; // ~1.33 MiB raw -> safely under D1 2MB TEXT limit when base64-encoded

const ALLOWED_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "image/avif",
  "image/svg+xml",
]);

function bytesToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const contentType = (request.headers.get("Content-Type") ?? "").toLowerCase();

  let mimeType = "";
  let bytes: Uint8Array;

  if (contentType.includes("multipart/form-data")) {
    const form = await request.formData();
    const file = form.get("file");
    if (!file || typeof file === "string") {
      return new Response(JSON.stringify({ error: "missing_file" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }
    const blob = file as File;
    mimeType = (blob.type || "").split(";")[0]?.trim().toLowerCase() ?? "";
    bytes = new Uint8Array(await blob.arrayBuffer());
  } else {
    mimeType = contentType.split(";")[0]?.trim().toLowerCase() ?? "";
    bytes = new Uint8Array(await request.arrayBuffer());
  }

  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    return new Response(
      JSON.stringify({ error: "unsupported_media_type", mimeType }),
      {
        status: 415,
        headers: { "Content-Type": "application/json" },
      },
    );
  }

  if (bytes.byteLength === 0) {
    return new Response(JSON.stringify({ error: "empty_image" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  if (bytes.byteLength > MAX_IMAGE_BYTES) {
    return new Response(
      JSON.stringify({
        error: "image_too_large",
        maxBytes: MAX_IMAGE_BYTES,
        actualBytes: bytes.byteLength,
      }),
      {
        status: 413,
        headers: { "Content-Type": "application/json" },
      },
    );
  }

  const id = crypto.randomUUID();
  const dataBase64 = bytesToBase64(bytes);
  const now = Date.now();

  await env.DB.prepare(
    `INSERT INTO note_images (id, mime_type, data_base64, size, created_at)
     VALUES (?, ?, ?, ?, ?)`,
  )
    .bind(id, mimeType, dataBase64, bytes.byteLength, now)
    .run();

  return new Response(
    JSON.stringify({
      id,
      url: `/api/images/${id}`,
      mimeType,
      size: bytes.byteLength,
    }),
    {
      status: 201,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "private, no-store",
      },
    },
  );
}
