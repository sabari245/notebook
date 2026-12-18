import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  ClipboardPaste,
  Code2,
  Download,
  FolderOpen,
  Maximize2,
  Trash2,
} from "lucide-react";

export interface ImageContextTarget {
  x: number;
  y: number;
  alt: string;
  src: string;
  from: number;
  to: number;
}

type ImageContextMenuProps = {
  target: ImageContextTarget | null;
  onClose: () => void;
  onReplaceFromComputer: (target: ImageContextTarget) => void;
  onReplaceFromClipboard: (target: ImageContextTarget) => void;
  onOpenViewer: (target: ImageContextTarget) => void;
  onEditMarkdown: (target: ImageContextTarget) => void;
  onRemove: (target: ImageContextTarget) => void;
};

export function ImageContextMenu({
  target,
  onClose,
  onReplaceFromComputer,
  onReplaceFromClipboard,
  onOpenViewer,
  onEditMarkdown,
  onRemove,
}: ImageContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number }>({
    left: target?.x ?? 0,
    top: target?.y ?? 0,
  });

  useLayoutEffect(() => {
    if (!target) return;
    const el = menuRef.current;
    const width = el?.offsetWidth ?? 220;
    const height = el?.offsetHeight ?? 240;
    const pad = 8;
    const left = Math.min(target.x, Math.max(pad, window.innerWidth - width - pad));
    const top = Math.min(target.y, Math.max(pad, window.innerHeight - height - pad));
    setPos({ left, top });
  }, [target]);

  useEffect(() => {
    if (!target) return;

    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    const onScroll = () => onClose();

    window.addEventListener("mousedown", onDown, true);
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      window.removeEventListener("mousedown", onDown, true);
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [target, onClose]);

  if (!target) return null;

  const handleDownload = () => {
    const a = document.createElement("a");
    a.href = target.src;
    a.download = `${target.alt || "image"}`;
    a.click();
    onClose();
  };

  return (
    <div
      ref={menuRef}
      role="menu"
      className="image-context-menu"
      style={{ left: `${pos.left}px`, top: `${pos.top}px` }}
      onContextMenu={e => e.preventDefault()}
    >
      <button
        type="button"
        role="menuitem"
        className="image-ctx-item"
        onClick={() => {
          onClose();
          onReplaceFromComputer(target);
        }}
      >
        <FolderOpen className="image-ctx-icon" strokeWidth={1.75} />
        <span>Replace from computer…</span>
      </button>
      <button
        type="button"
        role="menuitem"
        className="image-ctx-item"
        onClick={() => {
          onClose();
          onReplaceFromClipboard(target);
        }}
      >
        <ClipboardPaste className="image-ctx-icon" strokeWidth={1.75} />
        <span>Replace from clipboard</span>
      </button>

      <div className="image-ctx-divider" />

      <button
        type="button"
        role="menuitem"
        className="image-ctx-item"
        onClick={() => {
          onClose();
          onOpenViewer(target);
        }}
      >
        <Maximize2 className="image-ctx-icon" strokeWidth={1.75} />
        <span>Open in viewer</span>
      </button>
      <button
        type="button"
        role="menuitem"
        className="image-ctx-item"
        onClick={() => {
          onClose();
          onEditMarkdown(target);
        }}
      >
        <Code2 className="image-ctx-icon" strokeWidth={1.75} />
        <span>Edit Markdown</span>
      </button>
      <button
        type="button"
        role="menuitem"
        className="image-ctx-item"
        onClick={handleDownload}
      >
        <Download className="image-ctx-icon" strokeWidth={1.75} />
        <span>Download image</span>
      </button>

      <div className="image-ctx-divider" />

      <button
        type="button"
        role="menuitem"
        className="image-ctx-item image-ctx-item-danger"
        onClick={() => {
          onClose();
          onRemove(target);
        }}
      >
        <Trash2 className="image-ctx-icon" strokeWidth={1.75} />
        <span>Remove image</span>
      </button>
    </div>
  );
}
