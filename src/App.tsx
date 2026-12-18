import { useCallback, useEffect, useRef, useState } from "react";
import { PanelLeft, Plus } from "lucide-react";
import { Editor, type EditorHandle } from "./components/Editor";
import { FileNameEditor } from "./components/FileNameEditor";
import { MarkdownPreview } from "./components/MarkdownPreview";
import { Sidebar } from "./components/Sidebar";
import { StatusBar } from "./components/StatusBar";
import { Toolbar, type ViewMode } from "./components/Toolbar";
import { useNotes } from "./hooks/useNotes";
import { logoutSession } from "./utils/api";
import {
  DEFAULT_NOTE_TITLE,
  deriveTitleFromContent,
  noteFilename,
} from "./utils/filename";
import { toggleTaskInMarkdown } from "./utils/markdown";
import "./index.css";

const MIN_FONT = 12;
const MAX_FONT = 26;
const DEFAULT_FONT = 15;
const VIEW_MODE_KEY = "notepad-view-mode";
const LINE_NUMBERS_KEY = "notepad-line-numbers";

function loadViewMode(): ViewMode {
  try {
    const saved = localStorage.getItem(VIEW_MODE_KEY);
    if (saved === "write" || saved === "split" || saved === "preview") {
      return saved;
    }
  } catch {
    /* ignore */
  }
  return "write";
}

function loadShowLineNumbers(): boolean {
  try {
    const saved = localStorage.getItem(LINE_NUMBERS_KEY);
    if (saved === "false") return false;
  } catch {
    /* ignore */
  }
  return true;
}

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
  } = useNotes();

  const [sidebarOpen, setSidebarOpen] = useState(
    () => typeof window === "undefined" || window.innerWidth > 900,
  );
  const [fontSize, setFontSize] = useState(DEFAULT_FONT);
  const [spellCheck, setSpellCheck] = useState(true);
  const [viewMode, setViewMode] = useState<ViewMode>(loadViewMode);
  const [showLineNumbers, setShowLineNumbers] = useState<boolean>(
    loadShowLineNumbers,
  );
  const [copiedNote, setCopiedNote] = useState(false);
  const [stats, setStats] = useState({ line: 1, column: 1, chars: 0, words: 0 });

  useEffect(() => {
    try {
      localStorage.setItem(VIEW_MODE_KEY, viewMode);
    } catch {
      /* ignore */
    }
  }, [viewMode]);

  useEffect(() => {
    try {
      localStorage.setItem(LINE_NUMBERS_KEY, String(showLineNumbers));
    } catch {
      /* ignore */
    }
  }, [showLineNumbers]);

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

  const editorRef = useRef<EditorHandle>(null);
  const content = activeNote?.content ?? "";
  const displayTitle = activeNote ? noteFilename(activeNote) : DEFAULT_NOTE_TITLE;
  const isAutoTitled = activeNote
    ? activeNote.filename === DEFAULT_NOTE_TITLE ||
      activeNote.filename === deriveTitleFromContent(activeNote.content)
    : true;

  const onContentChange = useCallback(
    (value: string) => {
      if (activeNote) updateContent(activeNote.id, value);
    },
    [activeNote, updateContent],
  );

  const handleToggleTask = useCallback(
    (taskIndex: number) => {
      if (!activeNote) return;
      const next = toggleTaskInMarkdown(activeNote.content, taskIndex);
      if (next !== activeNote.content) {
        updateContent(activeNote.id, next);
      }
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

  const handleZoomIn = () => setFontSize(s => Math.min(MAX_FONT, s + 2));
  const handleZoomOut = () => setFontSize(s => Math.max(MIN_FONT, s - 2));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "e") {
        e.preventDefault();
        setViewMode(prev => (prev === "preview" ? "write" : "preview"));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (!activeNote) {
    return (
      <div className="app app-loading">
        <span>Loading notes...</span>
      </div>
    );
  }

  const showEditor = viewMode === "write" || viewMode === "split";
  const showPreview = viewMode === "preview" || viewMode === "split";

  return (
    <div className="app">
      <header className="app-header">
        <div className="header-left">
          <button
            type="button"
            className={`sidebar-toggle ${sidebarOpen ? "sidebar-toggle-active" : ""}`}
            onClick={() => setSidebarOpen(o => !o)}
            aria-label="Toggle sidebar"
            title="Toggle sidebar"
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
            title="New note"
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
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          showLineNumbers={showLineNumbers}
          onToggleLineNumbers={() => setShowLineNumbers(v => !v)}
          onDownload={handleDownload}
          onCopy={() => void handleCopy()}
          copiedNote={copiedNote}
          onUndo={() => editorRef.current?.undo()}
          onRedo={() => editorRef.current?.redo()}
          onZoomIn={handleZoomIn}
          onZoomOut={handleZoomOut}
          spellCheck={spellCheck}
          onToggleSpellCheck={() => setSpellCheck(s => !s)}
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

        <div className={`workspace workspace-${viewMode}`}>
          {showEditor && (
            <div className="editor-panel">
              <Editor
                ref={editorRef}
                content={content}
                onChange={onContentChange}
                fontSize={fontSize}
                spellCheck={spellCheck}
                showLineNumbers={showLineNumbers}
                onCursorChange={handleCursorChange}
                noteId={activeId}
              />
            </div>
          )}

          {showPreview && (
            <div className="preview-panel">
              <MarkdownPreview
                content={content}
                noteTitle={displayTitle}
                fontSize={fontSize}
                showCodeLineNumbers={showLineNumbers}
                onToggleTask={handleToggleTask}
              />
            </div>
          )}
        </div>
      </main>

      <StatusBar
        line={stats.line}
        column={stats.column}
        chars={stats.chars}
        words={stats.words}
        syncState={syncState}
        onLogout={() => void logoutSession()}
      />
    </div>
  );
}

export default App;
