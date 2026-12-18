import type { SyncState } from "../types/note";

type StatusBarProps = {
  line: number;
  column: number;
  chars: number;
  words: number;
  syncState: SyncState;
  liveMarkdown: boolean;
  onToggleLiveMarkdown: () => void;
};

const SYNC_LABELS: Record<SyncState, string> = {
  loading: "Syncing...",
  saving: "Saving...",
  synced: "Synced",
  offline: "Offline",
};

export function StatusBar({
  line,
  column,
  chars,
  words,
  syncState,
  liveMarkdown,
  onToggleLiveMarkdown,
}: StatusBarProps) {
  return (
    <footer className="status-bar">
      <span>
        Ln {line}, Col {column}
      </span>
      <div className="status-bar-right">
        <button
          type="button"
          className="status-mode-btn"
          onClick={onToggleLiveMarkdown}
          title="Toggle live Markdown rendering"
        >
          {liveMarkdown ? "Live MD" : "Raw MD"}
        </button>
        <span className="status-sep" aria-hidden="true">
          ·
        </span>
        <span className={`status-sync status-sync-${syncState}`}>
          {SYNC_LABELS[syncState]}
        </span>
        <span className="status-sep" aria-hidden="true">
          ·
        </span>
        <span>
          {chars} chars, {words} words
        </span>
      </div>
    </footer>
  );
}
