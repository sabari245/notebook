import type { ReactNode } from "react";
import {
  Check,
  Columns2,
  Copy,
  Download,
  Eye,
  Hash,
  PenLine,
  Redo2,
  SpellCheck,
  Undo2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";

export type ViewMode = "write" | "split" | "preview";

type ToolbarProps = {
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
  showLineNumbers: boolean;
  onToggleLineNumbers: () => void;
  onDownload: () => void;
  onCopy: () => void;
  copiedNote: boolean;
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
  disabled,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
  active?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className={`toolbar-btn ${active ? "toolbar-btn-active" : ""}`}
    >
      {children}
    </button>
  );
}

export function Toolbar({
  viewMode,
  onViewModeChange,
  showLineNumbers,
  onToggleLineNumbers,
  onDownload,
  onCopy,
  copiedNote,
  onUndo,
  onRedo,
  onZoomIn,
  onZoomOut,
  spellCheck,
  onToggleSpellCheck,
}: ToolbarProps) {
  const isPreviewOnly = viewMode === "preview";

  return (
    <div className="toolbar">
      <div className="view-mode-switch" role="tablist" aria-label="Editor view mode">
        <button
          type="button"
          role="tab"
          aria-selected={viewMode === "write"}
          className={`view-mode-btn ${viewMode === "write" ? "view-mode-btn-active" : ""}`}
          onClick={() => onViewModeChange("write")}
          title="Write mode"
        >
          <PenLine className="view-mode-icon" strokeWidth={1.75} />
          <span>Write</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={viewMode === "split"}
          className={`view-mode-btn view-mode-btn-split ${viewMode === "split" ? "view-mode-btn-active" : ""}`}
          onClick={() => onViewModeChange("split")}
          title="Split view (Write + Preview)"
        >
          <Columns2 className="view-mode-icon" strokeWidth={1.75} />
          <span>Split</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={viewMode === "preview"}
          className={`view-mode-btn ${viewMode === "preview" ? "view-mode-btn-active" : ""}`}
          onClick={() => onViewModeChange("preview")}
          title="Preview Markdown (Ctrl/Cmd+E)"
        >
          <Eye className="view-mode-icon" strokeWidth={1.75} />
          <span>Preview</span>
        </button>
      </div>

      <span className="toolbar-divider" />

      <ToolButton
        label="Toggle line numbers"
        onClick={onToggleLineNumbers}
        active={showLineNumbers}
      >
        <Hash className="toolbar-icon" strokeWidth={1.75} />
      </ToolButton>

      {!isPreviewOnly && (
        <>
          <ToolButton label="Undo (Ctrl/Cmd+Z)" onClick={onUndo}>
            <Undo2 className="toolbar-icon" strokeWidth={1.75} />
          </ToolButton>
          <ToolButton label="Redo (Ctrl/Cmd+Shift+Z)" onClick={onRedo}>
            <Redo2 className="toolbar-icon" strokeWidth={1.75} />
          </ToolButton>
        </>
      )}

      <span className="toolbar-divider" />

      <ToolButton label="Zoom out" onClick={onZoomOut}>
        <ZoomOut className="toolbar-icon" strokeWidth={1.75} />
      </ToolButton>
      <ToolButton label="Zoom in" onClick={onZoomIn}>
        <ZoomIn className="toolbar-icon" strokeWidth={1.75} />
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
      {!isPreviewOnly && (
        <ToolButton
          label="Spell check"
          onClick={onToggleSpellCheck}
          active={spellCheck}
        >
          <SpellCheck className="toolbar-icon" strokeWidth={1.75} />
        </ToolButton>
      )}
    </div>
  );
}
