import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
} from "react";
import { Compartment, EditorState } from "@codemirror/state";
import {
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
  placeholder,
} from "@codemirror/view";
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
  redo as cmRedo,
  undo as cmUndo,
} from "@codemirror/commands";
import {
  HighlightStyle,
  bracketMatching,
  syntaxHighlighting,
} from "@codemirror/language";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { search, searchKeymap } from "@codemirror/search";
import { tags } from "@lezer/highlight";
import { countChars, countWords } from "../utils/textStats";

export type EditorHandle = {
  undo: () => void;
  redo: () => void;
  getSelectedOrAllText: () => string;
  insertText: (text: string) => void;
  focus: () => void;
};

type EditorProps = {
  content: string;
  onChange: (value: string) => void;
  fontSize: number;
  spellCheck: boolean;
  showLineNumbers: boolean;
  onCursorChange: (line: number, column: number, chars: number, words: number) => void;
  noteId: string;
};

const notebookHighlightStyle = HighlightStyle.define([
  { tag: tags.heading1, color: "#f3dbc6", fontWeight: "700" },
  { tag: tags.heading2, color: "#efd2b9", fontWeight: "700" },
  { tag: tags.heading3, color: "#e8c8ad", fontWeight: "600" },
  { tag: [tags.heading4, tags.heading5, tags.heading6], color: "#e0bfa3", fontWeight: "600" },
  { tag: tags.strong, color: "#f5f3ef", fontWeight: "700" },
  { tag: tags.emphasis, color: "#e8e6e3", fontStyle: "italic" },
  { tag: tags.strikethrough, color: "#8b8f98", textDecoration: "line-through" },
  { tag: tags.link, color: "#d58b5c", textDecoration: "underline" },
  { tag: tags.url, color: "#98a9bc" },
  { tag: tags.quote, color: "#b6bac3", fontStyle: "italic" },
  { tag: tags.monospace, color: "#dfb98a" },
  { tag: [tags.processingInstruction, tags.meta, tags.punctuation], color: "#7f8490" },
  { tag: tags.list, color: "#c4784a" },
  { tag: tags.keyword, color: "#d88d62" },
  { tag: tags.string, color: "#a9c795" },
  { tag: tags.number, color: "#d4a66a" },
  { tag: tags.comment, color: "#7d828d", fontStyle: "italic" },
  { tag: tags.variableName, color: "#e2dfd9" },
  { tag: tags.typeName, color: "#9eb8d6" },
  { tag: tags.propertyName, color: "#c9b394" },
]);

const notebookBaseTheme = EditorView.theme(
  {
    "&": {
      height: "100%",
      backgroundColor: "transparent",
      color: "var(--color-notebook-text)",
      fontFamily: '"Cascadia Code", "JetBrains Mono", "Consolas", "Courier New", monospace',
    },
    "&.cm-focused": {
      outline: "none",
    },
    ".cm-scroller": {
      fontFamily: "inherit",
      overflow: "auto",
      lineHeight: "var(--editor-line-height)",
      fontSize: "var(--editor-font-size)",
    },
    ".cm-content": {
      minHeight: "100%",
      padding: "0 1.5rem 4rem 1.25rem",
      caretColor: "var(--color-notebook-accent)",
      backgroundImage:
        "repeating-linear-gradient(to bottom, transparent 0, transparent calc(var(--editor-line-height) - 1px), var(--color-notebook-line) calc(var(--editor-line-height) - 1px), var(--color-notebook-line) var(--editor-line-height))",
      backgroundSize: "100% var(--editor-line-height)",
      backgroundPosition: "0 0",
    },
    ".cm-line": {
      padding: "0",
      lineHeight: "var(--editor-line-height)",
    },
    ".cm-gutters": {
      backgroundColor: "#282a2f",
      color: "#6e737f",
      borderRight: "1px solid var(--color-notebook-margin)",
      minWidth: "46px",
      paddingRight: "4px",
      userSelect: "none",
    },
    ".cm-lineNumbers .cm-gutterElement": {
      padding: "0 10px 0 12px",
      minWidth: "36px",
      fontSize: "0.78em",
      lineHeight: "var(--editor-line-height)",
    },
    ".cm-activeLine": {
      backgroundColor: "rgba(255, 255, 255, 0.028)",
    },
    ".cm-activeLineGutter": {
      backgroundColor: "rgba(196, 120, 74, 0.1)",
      color: "var(--color-notebook-accent)",
    },
    ".cm-cursor, .cm-dropCursor": {
      borderLeftColor: "var(--color-notebook-accent)",
      borderLeftWidth: "2px",
    },
    "&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection": {
      backgroundColor: "rgba(166, 97, 58, 0.35)",
    },
    ".cm-placeholder": {
      color: "#6d727e",
    },
    ".cm-panels": {
      backgroundColor: "var(--color-notebook-surface)",
      color: "var(--color-notebook-text)",
      borderColor: "#35383f",
    },
    ".cm-searchMatch": {
      backgroundColor: "rgba(196, 120, 74, 0.28)",
      outline: "1px solid rgba(196, 120, 74, 0.6)",
    },
    ".cm-searchMatch.cm-searchMatch-selected": {
      backgroundColor: "rgba(196, 120, 74, 0.5)",
    },
  },
  { dark: true },
);

export const Editor = forwardRef<EditorHandle, EditorProps>(function Editor(
  {
    content,
    onChange,
    fontSize,
    spellCheck,
    showLineNumbers,
    onCursorChange,
    noteId,
  },
  ref,
) {
  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const lineNumCompRef = useRef(new Compartment());
  const spellCompRef = useRef(new Compartment());
  const onChangeRef = useRef(onChange);
  const onCursorChangeRef = useRef(onCursorChange);
  const suppressChangeRef = useRef(false);
  const activeNoteIdRef = useRef(noteId);

  onChangeRef.current = onChange;
  onCursorChangeRef.current = onCursorChange;

  const emitStats = (state: EditorState) => {
    const doc = state.doc;
    const text = doc.toString();
    const head = state.selection.main.head;
    const lineInfo = doc.lineAt(head);
    onCursorChangeRef.current(
      lineInfo.number,
      head - lineInfo.from + 1,
      countChars(text),
      countWords(text),
    );
  };

  const buildExtensions = (withLineNumbers: boolean, withSpellCheck: boolean) => [
    history(),
    bracketMatching(),
    search({ top: true }),
    EditorView.lineWrapping,
    highlightActiveLine(),
    highlightActiveLineGutter(),
    markdown({ base: markdownLanguage }),
    syntaxHighlighting(notebookHighlightStyle),
    notebookBaseTheme,
    placeholder("Start writing… Use # for title, ``` for code, or | tables |"),
    lineNumCompRef.current.of(withLineNumbers ? lineNumbers() : []),
    spellCompRef.current.of(
      EditorView.contentAttributes.of({
        spellcheck: withSpellCheck ? "true" : "false",
        "aria-label": "Note editor",
      }),
    ),
    keymap.of([indentWithTab, ...historyKeymap, ...searchKeymap, ...defaultKeymap]),
    EditorView.updateListener.of(update => {
      if (update.docChanged && !suppressChangeRef.current) {
        onChangeRef.current(update.state.doc.toString());
      }
      if (update.docChanged || update.selectionSet) {
        emitStats(update.state);
      }
    }),
  ];

  // Mount CodeMirror once
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const state = EditorState.create({
      doc: content,
      extensions: buildExtensions(showLineNumbers, spellCheck),
    });

    const view = new EditorView({
      state,
      parent: host,
    });

    viewRef.current = view;
    activeNoteIdRef.current = noteId;
    emitStats(view.state);

    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Reset editor state cleanly when switching notes
  useEffect(() => {
    const view = viewRef.current;
    if (!view || activeNoteIdRef.current === noteId) return;

    activeNoteIdRef.current = noteId;
    const nextState = EditorState.create({
      doc: content,
      extensions: buildExtensions(showLineNumbers, spellCheck),
    });
    view.setState(nextState);
    emitStats(view.state);
    view.focus();
  }, [noteId, content, showLineNumbers, spellCheck]);

  // Sync external content updates (e.g., task toggle in Preview or remote sync)
  useEffect(() => {
    const view = viewRef.current;
    if (!view || activeNoteIdRef.current !== noteId) return;
    const current = view.state.doc.toString();
    if (current === content) return;

    const prevHead = view.state.selection.main.head;
    const clampedHead = Math.min(prevHead, content.length);
    suppressChangeRef.current = true;
    view.dispatch({
      changes: { from: 0, to: current.length, insert: content },
      selection: { anchor: clampedHead },
    });
    suppressChangeRef.current = false;
    emitStats(view.state);
  }, [content, noteId]);

  // Reconfigure line numbers dynamically
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: lineNumCompRef.current.reconfigure(
        showLineNumbers ? lineNumbers() : [],
      ),
    });
  }, [showLineNumbers]);

  // Reconfigure spellcheck dynamically
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: spellCompRef.current.reconfigure(
        EditorView.contentAttributes.of({
          spellcheck: spellCheck ? "true" : "false",
          "aria-label": "Note editor",
        }),
      ),
    });
  }, [spellCheck]);

  useImperativeHandle(ref, () => ({
    undo: () => {
      const view = viewRef.current;
      if (view) cmUndo(view);
    },
    redo: () => {
      const view = viewRef.current;
      if (view) cmRedo(view);
    },
    getSelectedOrAllText: () => {
      const view = viewRef.current;
      if (!view) return content;
      const { from, to } = view.state.selection.main;
      if (from !== to) return view.state.sliceDoc(from, to);
      return view.state.doc.toString();
    },
    insertText: (text: string) => {
      const view = viewRef.current;
      if (!view) return;
      const { from, to } = view.state.selection.main;
      view.dispatch({
        changes: { from, to, insert: text },
        selection: { anchor: from + text.length },
      });
      view.focus();
    },
    focus: () => {
      viewRef.current?.focus();
    },
  }));

  const lineHeight = Math.round(fontSize * 1.65);

  return (
    <div
      className={`editor-wrapper ${showLineNumbers ? "editor-has-gutter" : "editor-no-gutter"}`}
      style={
        {
          "--editor-font-size": `${fontSize}px`,
          "--editor-line-height": `${lineHeight}px`,
        } as React.CSSProperties
      }
    >
      {!showLineNumbers && <div className="editor-margin" aria-hidden="true" />}
      <div ref={hostRef} className="editor-cm-host" />
    </div>
  );
});
