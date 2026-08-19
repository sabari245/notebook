import { useEffect, useRef, useState } from "react";
import { Pencil } from "lucide-react";
import { formatFileName, parseFileName } from "../utils/filename";

type FileNameEditorProps = {
  filename: string;
  extension: string;
  onRename: (filename: string, extension: string) => void;
};

export function FileNameEditor({
  filename,
  extension,
  onRename,
}: FileNameEditorProps) {
  const fullName = formatFileName(filename, extension);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(fullName);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!editing) setDraft(fullName);
  }, [fullName, editing]);

  useEffect(() => {
    if (editing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [editing]);

  const commit = () => {
    const parsed = parseFileName(draft);
    onRename(parsed.filename, parsed.extension);
    setEditing(false);
  };

  const cancel = () => {
    setDraft(fullName);
    setEditing(false);
  };

  if (editing) {
    return (
      <div className="file-name-editor file-name-editor-editing">
        <input
          ref={inputRef}
          className="file-name-input"
          value={draft}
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
          aria-label="File name"
        />
      </div>
    );
  }

  return (
    <div className="file-name-editor">
      <span className="file-name-label" title={fullName}>
        {filename}
        <span className="file-name-ext">.{extension}</span>
      </span>
      <button
        type="button"
        className="file-name-edit-btn"
        onClick={() => setEditing(true)}
        aria-label="Rename file"
        title="Rename file"
      >
        <Pencil className="file-name-edit-icon" strokeWidth={1.75} />
      </button>
    </div>
  );
}
