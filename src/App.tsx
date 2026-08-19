import { useCallback, useEffect, useRef, useState } from "react";
import { Editor, type EditorHandle } from "./components/Editor";
import { Sidebar } from "./components/Sidebar";
import { StatusBar } from "./components/StatusBar";
import { Toolbar } from "./components/Toolbar";
import { FileNameEditor } from "./components/FileNameEditor";
import { PanelLeft } from "lucide-react";
import { useNotes, useUndoRedo } from "./hooks/useNotes";
import "./index.css";

const MIN_FONT = 12;
const MAX_FONT = 28;
const DEFAULT_FONT = 16;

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
  } = useNotes();

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [fontSize, setFontSize] = useState(DEFAULT_FONT);
  const [spellCheck, setSpellCheck] = useState(true);
  const [stats, setStats] = useState({ line: 1, column: 1, chars: 0, words: 0 });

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

  const onContentChange = useCallback(
    (value: string) => {
      if (activeNote) updateContent(activeNote.id, value);
    },
    [activeNote, updateContent],
  );

  const { handleChange, undo, redo, resetHistory } = useUndoRedo(
    content,
    onContentChange,
  );

  const prevNoteId = useRef(activeId);
  useEffect(() => {
    if (prevNoteId.current !== activeId) {
      resetHistory(content);
      prevNoteId.current = activeId;
    }
  }, [activeId, content, resetHistory]);

  const getTextarea = () => editorRef.current?.getTextarea() ?? null;

  const handleCopy = useCallback(async () => {
    const el = getTextarea();
    const selected =
      el && el.selectionStart !== el.selectionEnd
        ? content.slice(el.selectionStart, el.selectionEnd)
        : content;
    await navigator.clipboard.writeText(selected);
  }, [content]);

  const handlePaste = useCallback(async () => {
    const el = getTextarea();
    if (!el) return;
    try {
      const text = await navigator.clipboard.readText();
      const start = el.selectionStart;
      const end = el.selectionEnd;
      handleChange(content.slice(0, start) + text + content.slice(end));
      requestAnimationFrame(() => {
        const pos = start + text.length;
        el.setSelectionRange(pos, pos);
        el.focus();
      });
    } catch {
      /* clipboard permission denied */
    }
  }, [content, handleChange]);

  const handleDownload = useCallback(() => {
    if (!activeNote) return;
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${activeNote.filename}.${activeNote.extension}`;
    a.click();
    URL.revokeObjectURL(url);
  }, [activeNote, content]);

  const handleZoomIn = () => setFontSize(s => Math.min(MAX_FONT, s + 2));
  const handleZoomOut = () => setFontSize(s => Math.max(MIN_FONT, s - 2));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey) {
        if (e.key === "z" && !e.shiftKey) {
          e.preventDefault();
          undo();
        } else if ((e.key === "z" && e.shiftKey) || e.key === "y") {
          e.preventDefault();
          redo();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undo, redo]);

  if (!activeNote) return null;

  return (
    <div className="app">
      <header className="app-header">
        <button
          type="button"
          className="sidebar-toggle"
          onClick={() => setSidebarOpen(o => !o)}
          aria-label="Toggle sidebar"
        >
          <PanelLeft className="toolbar-icon" strokeWidth={1.75} />
        </button>
        <Toolbar
          onNewNote={() => {
            addNote();
            setSearchQuery("");
          }}
          onDownload={handleDownload}
          onCopy={handleCopy}
          onPaste={handlePaste}
          onUndo={undo}
          onRedo={redo}
          onZoomIn={handleZoomIn}
          onZoomOut={handleZoomOut}
          spellCheck={spellCheck}
          onToggleSpellCheck={() => setSpellCheck(s => !s)}
        />
        <FileNameEditor
          filename={activeNote.filename}
          extension={activeNote.extension}
          onRename={(name, ext) => updateFileDetails(activeNote.id, name, ext)}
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
          }}
          onAdd={addNote}
          onDelete={deleteNote}
        />
        <div className="editor-panel">
          <Editor
            ref={editorRef}
            content={content}
            onChange={handleChange}
            fontSize={fontSize}
            spellCheck={spellCheck}
            onCursorChange={handleCursorChange}
            noteId={activeId}
          />
        </div>
      </main>

      <StatusBar
        line={stats.line}
        column={stats.column}
        chars={stats.chars}
        words={stats.words}
      />
    </div>
  );
}

export default App;
