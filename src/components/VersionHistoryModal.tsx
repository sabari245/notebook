import { useEffect, useMemo, useState } from "react";
import { BookmarkPlus, Check, Copy, History, RotateCcw, X } from "lucide-react";
import type { Note, NoteVersion } from "../types/note";
import {
  createNoteVersionSnapshot,
  fetchNoteVersions,
  restoreNoteVersion,
} from "../utils/api";

type VersionHistoryModalProps = {
  open: boolean;
  onClose: () => void;
  note: Note;
  onFlushPending: () => Promise<void> | void;
  onRestored: (note: Note) => void;
};

type DiffLine = {
  kind: "same" | "add" | "del";
  text: string;
};

function computeLineDiff(oldText: string, newText: string): DiffLine[] {
  const a = oldText.split("\n");
  const b = newText.split("\n");

  // Cap DP table size for very large notes to stay instant in the browser
  if (a.length * b.length > 250_000) {
    return [
      ...a.map(text => ({ kind: "del" as const, text })),
      ...b.map(text => ({ kind: "add" as const, text })),
    ];
  }

  const m = a.length;
  const n = b.length;
  const dp: Uint32Array[] = Array.from(
    { length: m + 1 },
    () => new Uint32Array(n + 1),
  );

  for (let i = m - 1; i >= 0; i--) {
    const row = dp[i]!;
    const nextRow = dp[i + 1]!;
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) {
        row[j] = nextRow[j + 1]! + 1;
      } else {
        row[j] = Math.max(nextRow[j]!, row[j + 1]!);
      }
    }
  }

  const result: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      result.push({ kind: "same", text: a[i]! });
      i++;
      j++;
    } else if (dp[i + 1]![j]! >= dp[i]![j + 1]!) {
      result.push({ kind: "del", text: a[i]! });
      i++;
    } else {
      result.push({ kind: "add", text: b[j]! });
      j++;
    }
  }
  while (i < m) {
    result.push({ kind: "del", text: a[i++]! });
  }
  while (j < n) {
    result.push({ kind: "add", text: b[j++]! });
  }
  return result;
}

function formatRelativeTime(ts: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return "just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  return new Date(ts).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

function formatExactTime(ts: number): string {
  return new Date(ts).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function VersionHistoryModal({
  open,
  onClose,
  note,
  onFlushPending,
  onRestored,
}: VersionHistoryModalProps) {
  const [versions, setVersions] = useState<NoteVersion[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [viewTab, setViewTab] = useState<"content" | "diff">("content");
  const [savingSnapshot, setSavingSnapshot] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;

    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        await onFlushPending();
        const list = await fetchNoteVersions(note.id);
        if (!cancelled) {
          setVersions(list);
          setSelectedId(list[0]?.id ?? null);
        }
      } catch (err) {
        if (!cancelled && (err as Error)?.message !== "unauthorized") {
          setError("Could not load version history.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [open, note.id, onFlushPending]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const selectedVersion = useMemo(
    () => versions.find(v => v.id === selectedId) ?? versions[0] ?? null,
    [versions, selectedId],
  );

  const diffLines = useMemo(() => {
    if (!selectedVersion || viewTab !== "diff") return [];
    return computeLineDiff(selectedVersion.content, note.content);
  }, [selectedVersion, note.content, viewTab]);

  if (!open) return null;

  const handleSaveSnapshot = async () => {
    setSavingSnapshot(true);
    setError(null);
    try {
      await onFlushPending();
      const updated = await createNoteVersionSnapshot(note.id);
      setVersions(updated);
      if (updated[0]) setSelectedId(updated[0].id);
    } catch (err) {
      if ((err as Error)?.message !== "unauthorized") {
        setError("Failed to save snapshot.");
      }
    } finally {
      setSavingSnapshot(false);
    }
  };

  const handleRestore = async () => {
    if (!selectedVersion) return;
    setRestoring(true);
    setError(null);
    try {
      const result = await restoreNoteVersion(note.id, selectedVersion.id);
      setVersions(result.versions);
      if (result.versions[0]) setSelectedId(result.versions[0].id);
      if (result.note) {
        onRestored(result.note);
      }
      onClose();
    } catch (err) {
      if ((err as Error)?.message !== "unauthorized") {
        setError("Failed to restore version.");
      }
    } finally {
      setRestoring(false);
    }
  };

  const handleCopyVersion = async () => {
    if (!selectedVersion) return;
    try {
      await navigator.clipboard.writeText(selectedVersion.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* ignore */
    }
  };

  const isSameAsCurrent =
    selectedVersion !== null &&
    selectedVersion.content === note.content &&
    selectedVersion.filename === note.filename;

  return (
    <div
      className="modal-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Version history"
    >
      <div className="modal-card history-modal" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <div className="history-header-title">
            <History className="modal-icon history-accent-icon" strokeWidth={1.75} />
            <h2 className="modal-title">Version history</h2>
            <span className="history-note-pill">{note.filename}</span>
          </div>
          <div className="history-header-actions">
            <button
              type="button"
              className="settings-secondary-btn"
              onClick={() => void handleSaveSnapshot()}
              disabled={savingSnapshot}
            >
              <BookmarkPlus className="settings-btn-icon" strokeWidth={1.75} />
              {savingSnapshot ? "Saving…" : "Save snapshot"}
            </button>
            <button
              type="button"
              className="modal-close-btn"
              onClick={onClose}
              aria-label="Close version history"
            >
              <X className="modal-icon" strokeWidth={1.75} />
            </button>
          </div>
        </div>

        {error && <div className="history-error">{error}</div>}

        <div className="history-layout">
          <div className="history-list">
            {loading && <p className="history-empty">Loading versions…</p>}
            {!loading && versions.length === 0 && (
              <p className="history-empty">
                No saved versions yet. Versions are captured automatically as you
                edit, or click <strong>Save snapshot</strong> above.
              </p>
            )}
            {!loading &&
              versions.map((ver, idx) => {
                const prev = versions[idx + 1];
                const delta = prev
                  ? ver.content.length - prev.content.length
                  : ver.content.length;
                const active = selectedVersion?.id === ver.id;
                return (
                  <button
                    key={ver.id}
                    type="button"
                    className={`history-item ${active ? "history-item-active" : ""}`}
                    onClick={() => setSelectedId(ver.id)}
                  >
                    <div className="history-item-top">
                      <span className="history-item-rev">
                        v{ver.revision}
                        {idx === 0 ? " · Latest" : ""}
                      </span>
                      <span className="history-item-rel">
                        {formatRelativeTime(ver.createdAt)}
                      </span>
                    </div>
                    <div className="history-item-title">{ver.filename}</div>
                    <div className="history-item-meta">
                      <span>{formatExactTime(ver.createdAt)}</span>
                      <span
                        className={`history-delta ${delta > 0 ? "history-delta-pos" : delta < 0 ? "history-delta-neg" : ""}`}
                      >
                        {delta > 0 ? `+${delta}` : delta} chars
                      </span>
                    </div>
                  </button>
                );
              })}
          </div>

          <div className="history-viewer">
            {selectedVersion ? (
              <>
                <div className="history-viewer-bar">
                  <div className="settings-pill-group">
                    <button
                      type="button"
                      className={`settings-pill ${viewTab === "content" ? "settings-pill-active" : ""}`}
                      onClick={() => setViewTab("content")}
                    >
                      Version content
                    </button>
                    <button
                      type="button"
                      className={`settings-pill ${viewTab === "diff" ? "settings-pill-active" : ""}`}
                      onClick={() => setViewTab("diff")}
                    >
                      Diff vs current
                    </button>
                  </div>

                  <div className="history-viewer-actions">
                    <button
                      type="button"
                      className="settings-secondary-btn"
                      onClick={() => void handleCopyVersion()}
                    >
                      {copied ? (
                        <>
                          <Check className="settings-btn-icon toolbar-icon-ok" strokeWidth={2} />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="settings-btn-icon" strokeWidth={1.75} />
                          Copy
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      className="settings-primary-btn"
                      onClick={() => void handleRestore()}
                      disabled={restoring || isSameAsCurrent}
                      title={
                        isSameAsCurrent
                          ? "Matches your current note"
                          : "Restore this version (current note is snapshotted first)"
                      }
                    >
                      <RotateCcw className="settings-btn-icon" strokeWidth={1.75} />
                      {restoring
                        ? "Restoring…"
                        : isSameAsCurrent
                          ? "Current version"
                          : "Restore version"}
                    </button>
                  </div>
                </div>

                <div className="history-viewer-body">
                  {viewTab === "content" ? (
                    <pre className="history-pre">{selectedVersion.content || "(empty note)"}</pre>
                  ) : (
                    <div className="history-diff">
                      {diffLines.map((line, idx) => (
                        <div
                          key={idx}
                          className={`history-diff-line history-diff-${line.kind}`}
                        >
                          <span className="history-diff-sign">
                            {line.kind === "add"
                              ? "+"
                              : line.kind === "del"
                                ? "−"
                                : " "}
                          </span>
                          <span className="history-diff-text">{line.text || " "}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="history-empty-viewer">
                Select a version to inspect or restore.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
