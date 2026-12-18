import { useCallback, useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  ClipboardPaste,
  Download,
  FolderOpen,
  Maximize,
  RotateCw,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type { DocumentImage } from "../utils/images";

type ImageLightboxProps = {
  images: DocumentImage[];
  activeIndex: number | null;
  onChangeIndex: (index: number) => void;
  onClose: () => void;
  onReplaceFromComputer: (img: DocumentImage) => void;
  onReplaceFromClipboard: (img: DocumentImage) => void;
};

const MIN_SCALE = 0.25;
const MAX_SCALE = 8;

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

export function ImageLightbox({
  images,
  activeIndex,
  onChangeIndex,
  onClose,
  onReplaceFromComputer,
  onReplaceFromClipboard,
}: ImageLightboxProps) {
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [rotation, setRotation] = useState(0);
  const [dragging, setDragging] = useState(false);

  const stageRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const isOpen =
    activeIndex !== null && activeIndex >= 0 && activeIndex < images.length;
  const current = isOpen ? images[activeIndex]! : null;
  const total = images.length;

  const resetTransform = useCallback(() => {
    setScale(1);
    setOffset({ x: 0, y: 0 });
    setRotation(0);
  }, []);

  // Reset pan/zoom when switching image or opening
  useEffect(() => {
    resetTransform();
  }, [activeIndex, current?.src, resetTransform]);

  const goPrev = useCallback(() => {
    if (activeIndex === null || total <= 1) return;
    onChangeIndex((activeIndex - 1 + total) % total);
  }, [activeIndex, total, onChangeIndex]);

  const goNext = useCallback(() => {
    if (activeIndex === null || total <= 1) return;
    onChangeIndex((activeIndex + 1) % total);
  }, [activeIndex, total, onChangeIndex]);

  const zoomBy = useCallback((factor: number, originX?: number, originY?: number) => {
    setScale(prevScale => {
      const nextScale = clamp(Number((prevScale * factor).toFixed(4)), MIN_SCALE, MAX_SCALE);
      const ratio = nextScale / prevScale;
      if (originX !== undefined && originY !== undefined && stageRef.current) {
        const rect = stageRef.current.getBoundingClientRect();
        const cx = originX - (rect.left + rect.width / 2);
        const cy = originY - (rect.top + rect.height / 2);
        setOffset(prev => ({
          x: cx - (cx - prev.x) * ratio,
          y: cy - (cy - prev.y) * ratio,
        }));
      }
      return nextScale;
    });
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        goPrev();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        goNext();
      } else if (e.key === "+" || e.key === "=") {
        e.preventDefault();
        zoomBy(1.25);
      } else if (e.key === "-") {
        e.preventDefault();
        zoomBy(0.8);
      } else if (e.key === "0") {
        e.preventDefault();
        resetTransform();
      } else if (e.key.toLowerCase() === "r") {
        e.preventDefault();
        setRotation(r => (r + 90) % 360);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose, goPrev, goNext, zoomBy, resetTransform]);

  if (!isOpen || !current) return null;

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
    zoomBy(factor, e.clientX, e.clientY);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origX: offset.x,
      origY: offset.y,
    };
    setDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    setOffset({
      x: drag.origX + (e.clientX - drag.startX),
      y: drag.origY + (e.clientY - drag.startY),
    });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragRef.current = null;
    setDragging(false);
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (Math.abs(scale - 1) > 0.05 || offset.x !== 0 || offset.y !== 0) {
      resetTransform();
    } else {
      zoomBy(2.4, e.clientX, e.clientY);
    }
  };

  const handleDownload = () => {
    const a = document.createElement("a");
    a.href = current.src;
    a.download = current.alt || `image-${current.index + 1}`;
    a.click();
  };

  return (
    <div
      className="lightbox-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Image viewer"
    >
      <div className="lightbox-topbar">
        <div className="lightbox-info">
          <span className="lightbox-counter">
            {(activeIndex ?? 0) + 1} / {total}
          </span>
          {current.alt && current.alt !== "image" && (
            <span className="lightbox-caption">{current.alt}</span>
          )}
        </div>

        <div className="lightbox-controls">
          <button
            type="button"
            className="lightbox-btn"
            onClick={() => zoomBy(0.8)}
            title="Zoom out (-)"
            aria-label="Zoom out"
          >
            <ZoomOut className="lightbox-icon" strokeWidth={1.75} />
          </button>
          <span className="lightbox-zoom-pct">{Math.round(scale * 100)}%</span>
          <button
            type="button"
            className="lightbox-btn"
            onClick={() => zoomBy(1.25)}
            title="Zoom in (+)"
            aria-label="Zoom in"
          >
            <ZoomIn className="lightbox-icon" strokeWidth={1.75} />
          </button>
          <button
            type="button"
            className="lightbox-btn"
            onClick={resetTransform}
            title="Reset zoom & pan (0)"
            aria-label="Reset zoom"
          >
            <Maximize className="lightbox-icon" strokeWidth={1.75} />
          </button>
          <button
            type="button"
            className="lightbox-btn"
            onClick={() => setRotation(r => (r + 90) % 360)}
            title="Rotate 90° (R)"
            aria-label="Rotate"
          >
            <RotateCw className="lightbox-icon" strokeWidth={1.75} />
          </button>

          <span className="lightbox-divider" />

          <button
            type="button"
            className="lightbox-btn"
            onClick={() => onReplaceFromComputer(current)}
            title="Replace from computer"
            aria-label="Replace from computer"
          >
            <FolderOpen className="lightbox-icon" strokeWidth={1.75} />
          </button>
          <button
            type="button"
            className="lightbox-btn"
            onClick={() => onReplaceFromClipboard(current)}
            title="Replace from clipboard"
            aria-label="Replace from clipboard"
          >
            <ClipboardPaste className="lightbox-icon" strokeWidth={1.75} />
          </button>
          <button
            type="button"
            className="lightbox-btn"
            onClick={handleDownload}
            title="Download image"
            aria-label="Download image"
          >
            <Download className="lightbox-icon" strokeWidth={1.75} />
          </button>

          <span className="lightbox-divider" />

          <button
            type="button"
            className="lightbox-btn"
            onClick={onClose}
            title="Close (Esc)"
            aria-label="Close image viewer"
          >
            <X className="lightbox-icon" strokeWidth={1.75} />
          </button>
        </div>
      </div>

      <div
        ref={stageRef}
        className={`lightbox-stage ${dragging ? "lightbox-stage-dragging" : ""}`}
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onDoubleClick={handleDoubleClick}
      >
        {total > 1 && (
          <button
            type="button"
            className="lightbox-nav lightbox-nav-prev"
            onPointerDown={e => e.stopPropagation()}
            onClick={e => {
              e.stopPropagation();
              goPrev();
            }}
            aria-label="Previous image"
            title="Previous image (←)"
          >
            <ChevronLeft className="lightbox-nav-icon" strokeWidth={2} />
          </button>
        )}

        <img
          src={current.src}
          alt={current.alt}
          draggable={false}
          className="lightbox-img"
          style={{
            transform: `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${scale}) rotate(${rotation}deg)`,
          }}
        />

        {total > 1 && (
          <button
            type="button"
            className="lightbox-nav lightbox-nav-next"
            onPointerDown={e => e.stopPropagation()}
            onClick={e => {
              e.stopPropagation();
              goNext();
            }}
            aria-label="Next image"
            title="Next image (→)"
          >
            <ChevronRight className="lightbox-nav-icon" strokeWidth={2} />
          </button>
        )}
      </div>

      {total > 1 && (
        <div className="lightbox-filmstrip" role="listbox" aria-label="Document images">
          {images.map((img, idx) => (
            <button
              key={`${img.from}-${img.src}`}
              type="button"
              role="option"
              aria-selected={idx === activeIndex}
              className={`lightbox-thumb ${idx === activeIndex ? "lightbox-thumb-active" : ""}`}
              onClick={() => onChangeIndex(idx)}
              title={img.alt || `Image ${idx + 1}`}
            >
              <img src={img.src} alt={img.alt} draggable={false} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
