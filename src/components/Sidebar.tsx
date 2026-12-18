import type { RefObject } from "react";
import { Plus, Search, Trash2, X } from "lucide-react";
import { groupNotesByDate } from "../utils/dateGroups";
import {
  DEFAULT_NOTE_TITLE,
  extractPreviewSnippet,
  noteFilename,
} from "../utils/filename";
import type { Note } from "../types/note";

type SidebarProps = {
  open: boolean;
  onClose: () => void;
  notes: Note[];
  activeId: string;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  onSelect: (id: string) => void;
  onAdd: () => void;
  onDelete: (id: string) => void;
  searchInputRef?: RefObject<HTMLInputElement | null>;
};

function formatNoteTimestamp(ts: number): string {
  const date = new Date(ts);
  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  if (sameDay) {
    return date.toLocaleTimeString(undefined, {
      hour: "numeric",
      minute: "2-digit",
    });
  }

  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

export function Sidebar({
  open,
  onClose,
  notes,
  activeId,
  searchQuery,
  onSearchChange,
  onSelect,
  onAdd,
  onDelete,
  searchInputRef,
}: SidebarProps) {
  const groups = groupNotesByDate(notes);
  const searching = searchQuery.trim().length > 0;

  return (
    <>
      <div
        className={`sidebar-backdrop ${open ? "sidebar-backdrop-visible" : ""}`}
        onClick={onClose}
        aria-hidden={!open}
      />
      <aside className={`sidebar ${open ? "sidebar-open" : ""}`}>
        <div className="sidebar-header">
          <h2 className="sidebar-title">Notes</h2>
          <button
            type="button"
            className="sidebar-icon-btn"
            onClick={onClose}
            aria-label="Close sidebar"
          >
            <X className="sidebar-icon" strokeWidth={1.75} />
          </button>
        </div>

        <div className="sidebar-search">
          <Search className="sidebar-search-icon" strokeWidth={1.75} />
          <input
            ref={searchInputRef}
            type="search"
            placeholder="Search notes..."
            value={searchQuery}
            onChange={e => onSearchChange(e.target.value)}
            className="sidebar-search-input"
          />
        </div>

        <button type="button" className="sidebar-new-btn" onClick={onAdd}>
          <Plus className="sidebar-icon" strokeWidth={1.75} />
          New note
        </button>

        <div className="sidebar-list">
          {notes.length === 0 && (
            <p className="sidebar-empty">No matching notes.</p>
          )}
          {searching ? (
            notes.map(note => (
              <NoteItem
                key={note.id}
                note={note}
                active={note.id === activeId}
                onSelect={onSelect}
                onDelete={onDelete}
                highlight={searchQuery}
              />
            ))
          ) : (
            groups.map(group => (
              <div key={group.label} className="sidebar-group">
                <h3 className="sidebar-group-label">{group.label}</h3>
                {group.notes.map(note => (
                  <NoteItem
                    key={note.id}
                    note={note}
                    active={note.id === activeId}
                    onSelect={onSelect}
                    onDelete={onDelete}
                  />
                ))}
              </div>
            ))
          )}
        </div>
      </aside>
    </>
  );
}

function NoteItem({
  note,
  active,
  onSelect,
  onDelete,
  highlight,
}: {
  note: Note;
  active: boolean;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
  highlight?: string;
}) {
  const title = noteFilename(note) || DEFAULT_NOTE_TITLE;
  const snippet = extractPreviewSnippet(note.content, title);
  const timestamp = formatNoteTimestamp(note.updatedAt);

  return (
    <div className={`sidebar-note ${active ? "sidebar-note-active" : ""}`}>
      <button
        type="button"
        className="sidebar-note-btn"
        onClick={() => onSelect(note.id)}
      >
        <div className="sidebar-note-row">
          <span className="sidebar-note-title">
            {highlight ? (
              <HighlightedText text={title} query={highlight} />
            ) : (
              title
            )}
          </span>
          <span className="sidebar-note-meta">{timestamp}</span>
        </div>
        {snippet && (
          <span className="sidebar-note-snippet">
            {highlight ? (
              <HighlightedText text={snippet} query={highlight} />
            ) : (
              snippet
            )}
          </span>
        )}
      </button>
      <button
        type="button"
        className="sidebar-delete-btn"
        onClick={e => {
          e.stopPropagation();
          onDelete(note.id);
        }}
        aria-label="Delete note"
        title="Delete note"
      >
        <Trash2 className="sidebar-icon-sm" strokeWidth={1.75} />
      </button>
    </div>
  );
}

function HighlightedText({ text, query }: { text: string; query: string }) {
  const lower = text.toLowerCase();
  const q = query.toLowerCase();
  const idx = lower.indexOf(q);
  if (idx === -1) return <>{text}</>;
  return (
    <>
      {text.slice(0, idx)}
      <mark className="search-highlight">{text.slice(idx, idx + query.length)}</mark>
      {text.slice(idx + query.length)}
    </>
  );
}
