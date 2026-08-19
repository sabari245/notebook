import type { GroupedNotes, Note } from "../types/note";

function startOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

function getGroupLabel(createdAt: number, now: Date): string {
  const created = startOfDay(new Date(createdAt));
  const today = startOfDay(now);
  const diffDays = Math.floor(
    (today.getTime() - created.getTime()) / (1000 * 60 * 60 * 24),
  );

  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Yesterday";

  const weekAgo = new Date(today);
  weekAgo.setDate(weekAgo.getDate() - 7);
  if (created >= weekAgo) return "This Week";

  const monthAgo = new Date(today);
  monthAgo.setMonth(monthAgo.getMonth() - 1);
  if (created >= monthAgo) return "This Month";

  return created.toLocaleDateString(undefined, {
    month: "long",
    year: "numeric",
  });
}

const GROUP_ORDER = ["Today", "Yesterday", "This Week", "This Month"];

export function groupNotesByDate(notes: Note[]): GroupedNotes[] {
  const now = new Date();
  const sorted = [...notes].sort((a, b) => b.updatedAt - a.updatedAt);
  const map = new Map<string, Note[]>();

  for (const note of sorted) {
    const label = getGroupLabel(note.createdAt, now);
    const existing = map.get(label) ?? [];
    existing.push(note);
    map.set(label, existing);
  }

  const ordered: GroupedNotes[] = [];
  for (const label of GROUP_ORDER) {
    const group = map.get(label);
    if (group) {
      ordered.push({ label, notes: group });
      map.delete(label);
    }
  }

  for (const [label, groupNotes] of map) {
    ordered.push({ label, notes: groupNotes });
  }

  return ordered;
}

export function notePreview(content: string): string {
  const line = content.split("\n").find(l => l.trim())?.trim();
  return line || "Untitled note";
}
