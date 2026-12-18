import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PanelLeft, Plus } from "lucide-react";
import { Editor, type EditorHandle } from "./components/Editor";
import { FileNameEditor } from "./components/FileNameEditor";
import {
  ImageContextMenu,
  type ImageContextTarget,
} from "./components/ImageContextMenu";
import { ImageLightbox } from "./components/ImageLightbox";
import { SettingsModal } from "./components/SettingsModal";
import { Sidebar } from "./components/Sidebar";
import { StatusBar } from "./components/StatusBar";
import { Toolbar } from "./components/Toolbar";
import { VersionHistoryModal } from "./components/VersionHistoryModal";
import { useNotes } from "./hooks/useNotes";
import { useSettings } from "./hooks/useSettings";
import {
  DEFAULT_NOTE_TITLE,
  deriveTitleFromContent,
  noteFilename,
} from "./utils/filename";
import {
  extractDocumentImages,
  pickImageFromComputer,
  readImageFromClipboard,
  uploadImageBlob,
  type DocumentImage,
} from "./utils/images";
import { matchesShortcut } from "./utils/settings";
import "./index.css";

export function App() {
  const {
    filteredNotes,
    activeNote,
    activeId,
    setActiveId,
    updateContent,
    updateFileDetails,
    addNote,
    deleteNote,
    searchQuery,
    setSearchQuery,
    syncState,
    flushPendingSaves,
    applyRestoredNote,
  } = useNotes();

  const {
    settings,
    updateSetting,
    updateShortcut,
    resetShortcuts,
    resetAllSettings,
    zoomIn,
    zoomOut,
  } = useSettings();

  const [sidebarOpen, setSidebarOpen] = useState(
    () => typeof window === "undefined" || window.innerWidth > 900,
  );
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [copiedNote, setCopiedNote] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [imageCtx, setImageCtx] = useState<ImageContextTarget | null>(null);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [stats, setStats] = useState({ line: 1, column: 1, chars: 0, words: 0 });

  const editorRef = useRef<EditorHandle>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 2600);
  }, []);

  const handleCursorChange = useCallback(
    (line: number, column: number, chars: number, words: number) => {
      setStats(prev => {
        if (
          prev.line === line &&
          prev.column === column &&
          prev.chars === chars &&
          prev.words === words
        ) {
          return prev;
        }
        return { line, column, chars, words };
      });
    },
    [],
  );

  const content = activeNote?.content ?? "";
  const displayTitle = activeNote ? noteFilename(activeNote) : DEFAULT_NOTE_TITLE;
  const isAutoTitled = activeNote
    ? activeNote.filename === DEFAULT_NOTE_TITLE ||
      activeNote.filename === deriveTitleFromContent(activeNote.content)
    : true;

  const documentImages = useMemo(
    () => extractDocumentImages(content),
    [content],
  );

  // Close lightbox if note switches or all images are deleted
  useEffect(() => {
    setLightboxIndex(null);
    setImageCtx(null);
  }, [activeId]);

  const onContentChange = useCallback(
    (value: string) => {
      if (activeNote) updateContent(activeNote.id, value);
    },
    [activeNote, updateContent],
  );

  const handleCopy = useCallback(async () => {
    const text = editorRef.current?.getSelectedOrAllText() ?? content;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedNote(true);
      setTimeout(() => setCopiedNote(false), 1500);
    } catch {
      /* clipboard permission denied */
    }
  }, [content]);

  const handleDownload = useCallback(() => {
    if (!activeNote) return;
    const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${displayTitle}.${activeNote.extension || "md"}`;
    a.click();
    URL.revokeObjectURL(url);
  }, [activeNote, content, displayTitle]);

  const handleInsertImageFromComputer = useCallback(async () => {
    const file = await pickImageFromComputer();
    if (!file) return;
    await editorRef.current?.insertUploadedImage(file, file.name);
  }, []);

  const handleOpenImageLightbox = useCallback(
    (imageFrom: number) => {
      const idx = documentImages.findIndex(img => img.from === imageFrom);
      if (idx !== -1) {
        setLightboxIndex(idx);
      } else if (documentImages.length > 0) {
        setLightboxIndex(0);
      }
    },
    [documentImages],
  );

  const replaceImageWithBlob = useCallback(
    async (
      target: Pick<DocumentImage, "from" | "to" | "alt">,
      blob: Blob,
      filename?: string,
    ) => {
      try {
        showToast("Uploading replacement image…");
        const uploaded = await uploadImageBlob(blob, filename);
        const nextAlt =
          target.alt && target.alt !== "image" ? target.alt : uploaded.alt;
        editorRef.current?.replaceRangeWithText(
          target.from,
          target.to,
          `![${nextAlt}](${uploaded.url})`,
        );
        showToast("Image replaced");
      } catch (err) {
        if ((err as Error)?.message !== "unauthorized") {
          showToast("Could not upload replacement image");
        }
      }
    },
    [showToast],
  );

  const handleReplaceFromComputer = useCallback(
    async (target: Pick<DocumentImage, "from" | "to" | "alt">) => {
      const file = await pickImageFromComputer();
      if (!file) return;
      await replaceImageWithBlob(target, file, file.name);
    },
    [replaceImageWithBlob],
  );

  const handleReplaceFromClipboard = useCallback(
    async (target: Pick<DocumentImage, "from" | "to" | "alt">) => {
      const blob = await readImageFromClipboard();
      if (!blob) {
        showToast("No image found on clipboard (or clipboard permission denied)");
        return;
      }
      await replaceImageWithBlob(target, blob, "pasted-image");
    },
    [replaceImageWithBlob, showToast],
  );

  // Global customizable keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (lightboxIndex !== null) return;

      if (settingsOpen) {
        if (matchesShortcut(e, settings.shortcuts.openSettings)) {
          e.preventDefault();
          setSettingsOpen(false);
        }
        return;
      }

      const { shortcuts } = settings;

      if (matchesShortcut(e, shortcuts.openSettings)) {
        e.preventDefault();
        setHistoryOpen(false);
        setSettingsOpen(true);
        return;
      }

      if (matchesShortcut(e, shortcuts.openHistory)) {
        e.preventDefault();
        setHistoryOpen(v => !v);
        return;
      }

      if (historyOpen) return;

      if (matchesShortcut(e, shortcuts.toggleSidebar)) {
        e.preventDefault();
        setSidebarOpen(o => !o);
        return;
      }

      if (matchesShortcut(e, shortcuts.newNote)) {
        e.preventDefault();
        addNote();
        setSearchQuery("");
        return;
      }

      if (matchesShortcut(e, shortcuts.searchNotes)) {
        e.preventDefault();
        setSidebarOpen(true);
        requestAnimationFrame(() => {
          searchInputRef.current?.focus();
          searchInputRef.current?.select();
        });
        return;
      }

      if (matchesShortcut(e, shortcuts.toggleLiveMarkdown)) {
        e.preventDefault();
        updateSetting("liveMarkdown", !settings.liveMarkdown);
        return;
      }

      if (matchesShortcut(e, shortcuts.toggleLineNumbers)) {
        e.preventDefault();
        updateSetting("showLineNumbers", !settings.showLineNumbers);
        return;
      }

      if (matchesShortcut(e, shortcuts.insertTable)) {
        e.preventDefault();
        editorRef.current?.insertTableTemplate();
        return;
      }

      if (matchesShortcut(e, shortcuts.insertCodeBlock)) {
        e.preventDefault();
        editorRef.current?.insertCodeBlockTemplate();
        return;
      }

      if (matchesShortcut(e, shortcuts.insertImage)) {
        e.preventDefault();
        void handleInsertImageFromComputer();
        return;
      }

      if (matchesShortcut(e, shortcuts.zoomIn)) {
        e.preventDefault();
        zoomIn();
        return;
      }

      if (matchesShortcut(e, shortcuts.zoomOut)) {
        e.preventDefault();
        zoomOut();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    settings,
    settingsOpen,
    historyOpen,
    lightboxIndex,
    addNote,
    setSearchQuery,
    updateSetting,
    handleInsertImageFromComputer,
    zoomIn,
    zoomOut,
  ]);

  if (!activeNote) {
    return (
      <div className="app app-loading">
        <span>Loading notes...</span>
      </div>
    );
  }

  return (
    <div className="app">
      <header className="app-header">
        <div className="header-left">
          <button
            type="button"
            className={`sidebar-toggle ${sidebarOpen ? "sidebar-toggle-active" : ""}`}
            onClick={() => setSidebarOpen(o => !o)}
            aria-label="Toggle sidebar"
            title={`Toggle sidebar (${settings.shortcuts.toggleSidebar})`}
          >
            <PanelLeft className="toolbar-icon" strokeWidth={1.75} />
          </button>
          <button
            type="button"
            className="header-new-btn"
            onClick={() => {
              addNote();
              setSearchQuery("");
            }}
            aria-label="New note"
            title={`New note (${settings.shortcuts.newNote})`}
          >
            <Plus className="toolbar-icon" strokeWidth={1.75} />
          </button>
          <FileNameEditor
            filename={displayTitle}
            extension={activeNote.extension}
            isAutoTitled={isAutoTitled}
            onRename={(name, ext) =>
              updateFileDetails(activeNote.id, name, ext)
            }
          />
        </div>

        <Toolbar
          shortcuts={settings.shortcuts}
          onUndo={() => editorRef.current?.undo()}
          onRedo={() => editorRef.current?.redo()}
          onInsertImage={() => void handleInsertImageFromComputer()}
          onCopy={() => void handleCopy()}
          copiedNote={copiedNote}
          onDownload={handleDownload}
          onOpenHistory={() => setHistoryOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
        />
      </header>

      <main className="app-main">
        <Sidebar
          open={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
          notes={filteredNotes}
          activeId={activeId}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchInputRef={searchInputRef}
          onSelect={id => {
            setActiveId(id);
            setSearchQuery("");
            if (window.innerWidth <= 768) {
              setSidebarOpen(false);
            }
          }}
          onAdd={() => {
            addNote();
            if (window.innerWidth <= 768) {
              setSidebarOpen(false);
            }
          }}
          onDelete={deleteNote}
        />

        <div className="workspace">
          <div className="editor-panel">
            <Editor
              ref={editorRef}
              content={content}
              onChange={onContentChange}
              fontSize={settings.fontSize}
              spellCheck={settings.spellCheck}
              showLineNumbers={settings.showLineNumbers}
              showRuledLines={settings.showRuledLines}
              liveMarkdown={settings.liveMarkdown}
              codeLineNumbers={settings.codeLineNumbers}
              wordWrap={settings.wordWrap}
              tabSize={settings.tabSize}
              noteTitle={displayTitle}
              onOpenImageLightbox={handleOpenImageLightbox}
              onImageContextMenu={setImageCtx}
              onNotify={showToast}
              onCursorChange={handleCursorChange}
              noteId={activeId}
            />
          </div>
        </div>
      </main>

      <StatusBar
        line={stats.line}
        column={stats.column}
        chars={stats.chars}
        words={stats.words}
        syncState={syncState}
        liveMarkdown={settings.liveMarkdown}
        onToggleLiveMarkdown={() =>
          updateSetting("liveMarkdown", !settings.liveMarkdown)
        }
      />

      {toast && (
        <div className="toast-banner" role="status" aria-live="polite">
          {toast}
        </div>
      )}

      <ImageContextMenu
        target={imageCtx}
        onClose={() => setImageCtx(null)}
        onReplaceFromComputer={t => void handleReplaceFromComputer(t)}
        onReplaceFromClipboard={t => void handleReplaceFromClipboard(t)}
        onOpenViewer={t => handleOpenImageLightbox(t.from)}
        onEditMarkdown={t => editorRef.current?.focusPosition(t.from + 2)}
        onRemove={t => editorRef.current?.replaceRangeWithText(t.from, t.to, "")}
      />

      <ImageLightbox
        images={documentImages}
        activeIndex={lightboxIndex}
        onChangeIndex={setLightboxIndex}
        onClose={() => setLightboxIndex(null)}
        onReplaceFromComputer={img => void handleReplaceFromComputer(img)}
        onReplaceFromClipboard={img => void handleReplaceFromClipboard(img)}
      />

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        onUpdateSetting={updateSetting}
        onUpdateShortcut={updateShortcut}
        onResetShortcuts={resetShortcuts}
        onResetAll={resetAllSettings}
      />

      <VersionHistoryModal
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        note={activeNote}
        onFlushPending={() => flushPendingSaves(false)}
        onRestored={applyRestoredNote}
      />
    </div>
  );
}

export default App;
