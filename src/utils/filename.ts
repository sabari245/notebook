export const DEFAULT_NOTE_TITLE = "Untitled note";

export function sanitizeFilename(name: string): string {
  return (
    name
      .trim()
      .replace(/\.(md|txt)$/i, "")
      .replace(/[<>:"/\\|?*]/g, "")
      .slice(0, 100) || DEFAULT_NOTE_TITLE
  );
}

export function sanitizeExtension(ext: string): string {
  const clean = ext
    .trim()
    .replace(/^\.+/, "")
    .replace(/[^a-zA-Z0-9]/g, "")
    .slice(0, 10);
  return clean || "md";
}

export function formatFileName(filename: string, extension: string): string {
  return `${sanitizeFilename(filename)}.${sanitizeExtension(extension)}`;
}

export function parseFileName(
  input: string,
  fallbackExtension = "md",
): {
  filename: string;
  extension: string;
} {
  const trimmed = input.trim();
  if (!trimmed) {
    return { filename: DEFAULT_NOTE_TITLE, extension: sanitizeExtension(fallbackExtension) };
  }

  const lastDot = trimmed.lastIndexOf(".");
  if (lastDot <= 0 || lastDot === trimmed.length - 1) {
    return {
      filename: sanitizeFilename(trimmed),
      extension: sanitizeExtension(fallbackExtension),
    };
  }

  const possibleExt = trimmed.slice(lastDot + 1);
  if (!/^[a-zA-Z0-9]{1,10}$/.test(possibleExt)) {
    return {
      filename: sanitizeFilename(trimmed),
      extension: sanitizeExtension(fallbackExtension),
    };
  }

  return {
    filename: sanitizeFilename(trimmed.slice(0, lastDot)),
    extension: sanitizeExtension(possibleExt),
  };
}

function stripMarkdownLine(line: string): string {
  return line
    .trim()
    .replace(/^#{1,6}\s+/, "")
    .replace(/^>\s*/, "")
    .replace(/^[-*+]\s+\[[ xX]\]\s+/, "")
    .replace(/^[-*+]\s+/, "")
    .replace(/^\d+\.\s+/, "")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[`*_~]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function deriveTitleFromContent(content: string): string {
  const lines = content.split(/\r?\n/);
  let inCodeFence = false;
  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (/^(`{3,}|~{3,})/.test(trimmed)) {
      inCodeFence = !inCodeFence;
      continue;
    }
    if (inCodeFence || !trimmed) continue;
    if (/^[-*_]{3,}$/.test(trimmed)) continue;

    const cleaned = stripMarkdownLine(trimmed);
    if (cleaned) {
      return sanitizeFilename(cleaned).slice(0, 80);
    }
  }
  return DEFAULT_NOTE_TITLE;
}

export function extractPreviewSnippet(content: string, title: string): string {
  const lines = content.split(/\r?\n/);
  const normalizedTitle = title.trim().toLowerCase();
  let inCodeFence = false;
  let skippedTitle = false;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (/^(`{3,}|~{3,})/.test(trimmed)) {
      inCodeFence = !inCodeFence;
      continue;
    }
    if (!trimmed) continue;
    if (/^[-*_]{3,}$/.test(trimmed)) continue;

    const cleaned = inCodeFence ? trimmed : stripMarkdownLine(trimmed);
    if (!cleaned) continue;

    if (!skippedTitle && cleaned.toLowerCase().startsWith(normalizedTitle) && normalizedTitle !== DEFAULT_NOTE_TITLE.toLowerCase()) {
      skippedTitle = true;
      continue;
    }
    return cleaned.slice(0, 90);
  }
  return "";
}

export function noteFilename(note: { filename?: string; content: string }): string {
  const explicit = note.filename?.trim();
  if (explicit && explicit !== DEFAULT_NOTE_TITLE) {
    return sanitizeFilename(explicit);
  }
  return deriveTitleFromContent(note.content);
}
