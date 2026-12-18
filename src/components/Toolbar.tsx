import type { ReactNode } from "react";
import {
  Check,
  Copy,
  Download,
  History,
  ImagePlus,
  Redo2,
  Settings,
  Undo2,
} from "lucide-react";
import type { ShortcutMap } from "../utils/settings";

type ToolbarProps = {
  shortcuts: ShortcutMap;
  onUndo: () => void;
  onRedo: () => void;
  onInsertImage: () => void;
  onCopy: () => void;
  copiedNote: boolean;
  onDownload: () => void;
  onOpenHistory: () => void;
  onOpenSettings: () => void;
};

function ToolButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      className="toolbar-btn"
    >
      {children}
    </button>
  );
}

export function Toolbar({
  shortcuts,
  onUndo,
  onRedo,
  onInsertImage,
  onCopy,
  copiedNote,
  onDownload,
  onOpenHistory,
  onOpenSettings,
}: ToolbarProps) {
  return (
    <div className="toolbar">
      <ToolButton label="Undo (Ctrl/Cmd+Z)" onClick={onUndo}>
        <Undo2 className="toolbar-icon" strokeWidth={1.75} />
      </ToolButton>
      <ToolButton label="Redo (Ctrl/Cmd+Shift+Z)" onClick={onRedo}>
        <Redo2 className="toolbar-icon" strokeWidth={1.75} />
      </ToolButton>

      <ToolButton
        label={`Insert image (${shortcuts.insertImage})`}
        onClick={onInsertImage}
      >
        <ImagePlus className="toolbar-icon" strokeWidth={1.75} />
      </ToolButton>

      <span className="toolbar-divider" />

      <ToolButton label={copiedNote ? "Copied!" : "Copy note"} onClick={onCopy}>
        {copiedNote ? (
          <Check className="toolbar-icon toolbar-icon-ok" strokeWidth={2} />
        ) : (
          <Copy className="toolbar-icon" strokeWidth={1.75} />
        )}
      </ToolButton>
      <ToolButton label="Download note" onClick={onDownload}>
        <Download className="toolbar-icon" strokeWidth={1.75} />
      </ToolButton>

      <span className="toolbar-divider" />

      <ToolButton
        label={`Version history (${shortcuts.openHistory})`}
        onClick={onOpenHistory}
      >
        <History className="toolbar-icon" strokeWidth={1.75} />
      </ToolButton>
      <ToolButton
        label={`Settings (${shortcuts.openSettings})`}
        onClick={onOpenSettings}
      >
        <Settings className="toolbar-icon" strokeWidth={1.75} />
      </ToolButton>
    </div>
  );
}
