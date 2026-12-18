export interface DocumentImage {
  index: number;
  alt: string;
  src: string;
  from: number;
  to: number;
}

const MAX_UPLOAD_BYTES = 1_350_000;
const MAX_DIMENSION = 2200;

function loadImageElement(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = err => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number,
): Promise<Blob | null> {
  return new Promise(resolve => {
    canvas.toBlob(blob => resolve(blob), mimeType, quality);
  });
}

export async function prepareImageForUpload(input: Blob): Promise<Blob> {
  const mime = (input.type || "image/png").toLowerCase();
  if (
    input.size <= MAX_UPLOAD_BYTES ||
    mime === "image/svg+xml" ||
    mime === "image/gif"
  ) {
    return input;
  }

  const img = await loadImageElement(input);
  let width = img.naturalWidth || img.width;
  let height = img.naturalHeight || img.height;

  const scale = Math.min(1, MAX_DIMENSION / Math.max(width, height, 1));
  width = Math.max(1, Math.round(width * scale));
  height = Math.max(1, Math.round(height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return input;
  ctx.drawImage(img, 0, 0, width, height);

  for (const targetMime of ["image/webp", "image/jpeg"]) {
    for (const quality of [0.86, 0.76, 0.65, 0.52]) {
      const candidate = await canvasToBlob(canvas, targetMime, quality);
      if (candidate && candidate.size <= MAX_UPLOAD_BYTES) {
        return candidate;
      }
    }
  }

  // Final smaller scale pass for gigantic images
  canvas.width = Math.max(1, Math.round(width * 0.6));
  canvas.height = Math.max(1, Math.round(height * 0.6));
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const smaller = await canvasToBlob(canvas, "image/jpeg", 0.72);
  return smaller ?? input;
}

export function cleanImageAlt(filename?: string): string {
  if (!filename) return "image";
  const stripped = filename
    .replace(/\.[^.]+$/, "")
    .replace(/[\[\]()]/g, "")
    .trim();
  return stripped.slice(0, 80) || "image";
}

export async function uploadImageBlob(
  blob: Blob,
  filename?: string,
): Promise<{ id: string; url: string; alt: string }> {
  const prepared = await prepareImageForUpload(blob);
  const mimeType = prepared.type || "image/png";

  const res = await fetch("/api/images", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": mimeType },
    body: prepared,
  });

  if (res.status === 401) {
    window.location.assign("/auth/login");
    throw new Error("unauthorized");
  }
  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Image upload failed (${res.status}): ${errText}`);
  }

  const data = (await res.json()) as { id: string; url: string };
  return {
    id: data.id,
    url: data.url,
    alt: cleanImageAlt(filename),
  };
}

export async function readImageFromClipboard(): Promise<Blob | null> {
  if (!navigator.clipboard || typeof navigator.clipboard.read !== "function") {
    return null;
  }
  try {
    const items = await navigator.clipboard.read();
    for (const item of items) {
      const imageType = item.types.find(t => t.startsWith("image/"));
      if (imageType) {
        return await item.getType(imageType);
      }
    }
    return null;
  } catch {
    return null;
  }
}

export function pickImageFromComputer(): Promise<File | null> {
  return new Promise(resolve => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/png,image/jpeg,image/webp,image/gif,image/avif,image/svg+xml";
    input.style.display = "none";

    let settled = false;
    const finish = (file: File | null) => {
      if (settled) return;
      settled = true;
      input.remove();
      resolve(file);
    };

    input.addEventListener("change", () => {
      finish(input.files?.[0] ?? null);
    });
    input.addEventListener("cancel", () => finish(null));

    document.body.appendChild(input);
    input.click();
  });
}

export function isAllowedImageSrc(src: string): boolean {
  const trimmed = src.trim();
  return (
    trimmed.startsWith("/api/images/") ||
    /^https?:\/\//i.test(trimmed) ||
    /^data:image\/(png|jpeg|webp|gif|avif);base64,/i.test(trimmed)
  );
}

export function extractDocumentImages(content: string): DocumentImage[] {
  const images: DocumentImage[] = [];
  const lines = content.split("\n");
  let offset = 0;
  let inCodeFence = false;
  let fenceChar = "";

  const imgRegex = /!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;

  for (const line of lines) {
    const fenceMatch = line.match(/^\s*(`{3,}|~{3,})/);
    if (fenceMatch) {
      const marker = fenceMatch[1]![0]!;
      if (!inCodeFence) {
        inCodeFence = true;
        fenceChar = marker;
      } else if (marker === fenceChar) {
        inCodeFence = false;
      }
      offset += line.length + 1;
      continue;
    }

    if (!inCodeFence) {
      imgRegex.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = imgRegex.exec(line)) !== null) {
        const alt = match[1] ?? "";
        const src = match[2] ?? "";
        if (isAllowedImageSrc(src)) {
          images.push({
            index: images.length,
            alt,
            src,
            from: offset + match.index,
            to: offset + match.index + match[0].length,
          });
        }
      }
    }

    offset += line.length + 1;
  }

  return images;
}
