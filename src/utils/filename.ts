export function sanitizeFilename(name: string): string {
  return (
    name
      .trim()
      .replace(/\.txt$/i, "")
      .replace(/[<>:"/\\|?*]/g, "")
      .slice(0, 100) || "Untitled note"
  );
}

export function sanitizeExtension(ext: string): string {
  const clean = ext
    .trim()
    .replace(/^\.+/, "")
    .replace(/[^a-zA-Z0-9]/g, "")
    .slice(0, 10);
  return clean || "txt";
}

export function formatFileName(filename: string, extension: string): string {
  return `${sanitizeFilename(filename)}.${sanitizeExtension(extension)}`;
}

export function parseFileName(input: string): {
  filename: string;
  extension: string;
} {
  const trimmed = input.trim();
  if (!trimmed) {
    return { filename: "Untitled note", extension: "txt" };
  }

  const lastDot = trimmed.lastIndexOf(".");
  if (lastDot <= 0 || lastDot === trimmed.length - 1) {
    return { filename: sanitizeFilename(trimmed), extension: "txt" };
  }

  return {
    filename: sanitizeFilename(trimmed.slice(0, lastDot)),
    extension: sanitizeExtension(trimmed.slice(lastDot + 1)),
  };
}

export function noteFilename(note: { filename?: string; content: string }): string {
  if (note.filename?.trim()) return note.filename.trim();
  const line = note.content.split("\n").find(l => l.trim())?.trim();
  const base = line?.replace(/[<>:"/\\|?*]/g, "").slice(0, 100) || "Untitled note";
  return base;
}
