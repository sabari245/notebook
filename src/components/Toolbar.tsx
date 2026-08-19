import type { ReactNode } from "react";
import {
  ClipboardPaste,
  Copy,
  Download,
  Plus,
  Redo2,
  SpellCheck,
  Undo2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";

type ToolbarProps = {
  onNewNote: () => void;
  onDownload: () => void;
  onCopy: () => void;
  onPaste: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  spellCheck: boolean;
  onToggleSpellCheck: () => void;
};

function ToolButton({
  label,
  onClick,
  children,
  active,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
  active?: boolean;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      className={`toolbar-btn ${active ? "toolbar-btn-active" : ""}`}
    >
      {children}
    </button>
  );
}

export function Toolbar({
  onNewNote,
  onDownload,
  onCopy,
  onPaste,
  onUndo,
  onRedo,
  onZoomIn,
  onZoomOut,
  spellCheck,
  onToggleSpellCheck,
}: ToolbarProps) {
  return (
    <div className="toolbar">
      <ToolButton label="New note" onClick={onNewNote}>
        <Plus className="toolbar-icon" strokeWidth={1.75} />
      </ToolButton>
      <span className="toolbar-divider" />
      <ToolButton label="Download" onClick={onDownload}>
        <Download className="toolbar-icon" strokeWidth={1.75} />
      </ToolButton>
      <ToolButton label="Copy" onClick={onCopy}>
        <Copy className="toolbar-icon" strokeWidth={1.75} />
      </ToolButton>
      <ToolButton label="Paste" onClick={onPaste}>
        <ClipboardPaste className="toolbar-icon" strokeWidth={1.75} />
      </ToolButton>
      <span className="toolbar-divider" />
      <ToolButton label="Undo" onClick={onUndo}>
        <Undo2 className="toolbar-icon" strokeWidth={1.75} />
      </ToolButton>
      <ToolButton label="Redo" onClick={onRedo}>
        <Redo2 className="toolbar-icon" strokeWidth={1.75} />
      </ToolButton>
      <span className="toolbar-divider" />
      <ToolButton label="Zoom in" onClick={onZoomIn}>
        <ZoomIn className="toolbar-icon" strokeWidth={1.75} />
      </ToolButton>
      <ToolButton label="Zoom out" onClick={onZoomOut}>
        <ZoomOut className="toolbar-icon" strokeWidth={1.75} />
      </ToolButton>
      <span className="toolbar-divider" />
      <ToolButton
        label="Spell check"
        onClick={onToggleSpellCheck}
        active={spellCheck}
      >
        <SpellCheck className="toolbar-icon" strokeWidth={1.75} />
      </ToolButton>
    </div>
  );
}
