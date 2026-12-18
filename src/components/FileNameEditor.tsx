import { useEffect, useRef, useState } from "react";
import { DEFAULT_NOTE_TITLE, parseFileName } from "../utils/filename";

type FileNameEditorProps = {
  filename: string;
  extension: string;
  isAutoTitled: boolean;
  onRename: (filename: string, extension: string) => void;
};

export function FileNameEditor({
  filename,
  extension,
  isAutoTitled,
  onRename,
}: FileNameEditorProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [editing]);

  const startEditing = () => {
    setDraft(filename === DEFAULT_NOTE_TITLE ? "" : filename);
    setEditing(true);
  };

  const commit = () => {
    const trimmed = draft.trim();
    if (!trimmed) {
      onRename("", extension);
    } else {
      const parsed = parseFileName(trimmed, extension);
      onRename(parsed.filename, parsed.extension);
    }
    setEditing(false);
  };

  const cancel = () => {
    setEditing(false);
  };

  if (editing) {
    return (
      <div className="file-name-editor file-name-editor-editing">
        <input
          ref={inputRef}
          type="text"
          className="file-name-input"
          value={draft}
          placeholder="Auto from first line…"
          onChange={e => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={e => {
            if (e.key === "Enter") {
              e.preventDefault();
              commit();
            } else if (e.key === "Escape") {
              e.preventDefault();
              cancel();
            }
          }}
          aria-label="Note title"
        />
      </div>
    );
  }

  return (
    <div className="file-name-editor">
      <button
        type="button"
        className="file-name-label"
        onClick={startEditing}
        title={
          isAutoTitled
            ? "Auto-titled from first line (click to set custom name)"
            : "Click to rename (clear to auto-title from first line)"
        }
      >
        <span className="file-name-text">{filename || DEFAULT_NOTE_TITLE}</span>
        {extension && extension !== "md" && extension !== "txt" && (
          <span className="file-name-ext">.{extension}</span>
        )}
      </button>
    </div>
  );
}
