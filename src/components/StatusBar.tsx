import type { SyncState } from "../types/note";

type StatusBarProps = {
  line: number;
  column: number;
  chars: number;
  words: number;
  syncState: SyncState;
  onLogout: () => void;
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
  onLogout,
}: StatusBarProps) {
  return (
    <footer className="status-bar">
      <span>
        Line {line}, Column {column}
      </span>
      <div className="status-bar-right">
        <span className={`status-sync status-sync-${syncState}`}>
          {SYNC_LABELS[syncState]}
        </span>
        <span className="status-sep" aria-hidden="true">
          ·
        </span>
        <span>
          Chars {chars}, Words {words}
        </span>
        <span className="status-sep" aria-hidden="true">
          ·
        </span>
        <button
          type="button"
          className="status-logout-btn"
          onClick={onLogout}
        >
          Sign out
        </button>
      </div>
    </footer>
  );
}
