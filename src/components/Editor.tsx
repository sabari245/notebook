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
  indentUnit,
  syntaxHighlighting,
} from "@codemirror/language";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { search, searchKeymap } from "@codemirror/search";
import { tags } from "@lezer/highlight";
import {
  liveMarkdownConfigFacet,
  liveMarkdownExtension,
} from "../editor/liveMarkdown";
import type { ImageContextTarget } from "./ImageContextMenu";
import { uploadImageBlob } from "../utils/images";
import { countChars, countWords } from "../utils/textStats";

export type EditorHandle = {
  undo: () => void;
  redo: () => void;
  getSelectedOrAllText: () => string;
  insertText: (text: string, cursorOffset?: number) => void;
  insertTableTemplate: () => void;
  insertCodeBlockTemplate: () => void;
  insertUploadedImage: (blob: Blob, filename?: string) => Promise<void>;
  replaceRangeWithText: (from: number, to: number, text: string) => void;
  focusPosition: (pos: number) => void;
  focus: () => void;
};

type EditorProps = {
  content: string;
  onChange: (value: string) => void;
  fontSize: number;
  spellCheck: boolean;
  showLineNumbers: boolean;
  showRuledLines: boolean;
  liveMarkdown: boolean;
  codeLineNumbers: boolean;
  wordWrap: boolean;
  tabSize: 2 | 4;
  noteTitle: string;
  onOpenImageLightbox: (imageFrom: number) => void;
  onImageContextMenu: (target: ImageContextTarget) => void;
  onNotify?: (message: string) => void;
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
      padding: "0.35rem 1.75rem 6rem 1.35rem",
      caretColor: "var(--color-notebook-accent)",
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
      backgroundColor: "rgba(255, 255, 255, 0.024)",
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
    showRuledLines,
    liveMarkdown,
    codeLineNumbers,
    wordWrap,
    tabSize,
    noteTitle,
    onOpenImageLightbox,
    onImageContextMenu,
    onNotify,
    onCursorChange,
    noteId,
  },
  ref,
) {
  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const lineNumCompRef = useRef(new Compartment());
  const spellCompRef = useRef(new Compartment());
  const liveCompRef = useRef(new Compartment());
  const wrapCompRef = useRef(new Compartment());
  const tabCompRef = useRef(new Compartment());
  const onChangeRef = useRef(onChange);
  const onCursorChangeRef = useRef(onCursorChange);
  const onOpenImageLightboxRef = useRef(onOpenImageLightbox);
  const onImageContextMenuRef = useRef(onImageContextMenu);
  const onNotifyRef = useRef(onNotify);
  const suppressChangeRef = useRef(false);
  const activeNoteIdRef = useRef(noteId);

  onChangeRef.current = onChange;
  onCursorChangeRef.current = onCursorChange;
  onOpenImageLightboxRef.current = onOpenImageLightbox;
  onImageContextMenuRef.current = onImageContextMenu;
  onNotifyRef.current = onNotify;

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

  const uploadAndInsertAt = async (
    blob: Blob,
    filename?: string,
    insertAt?: number,
  ) => {
    const view = viewRef.current;
    if (!view) return;
    const pos = insertAt ?? view.state.selection.main.from;
    const to = insertAt ?? view.state.selection.main.to;
    const line = view.state.doc.lineAt(pos);
    const prefix = line.text.trim().length > 0 && pos === line.to ? "\n\n" : "";
    const placeholderToken = `![Uploading image…](upload-${Date.now()}-${Math.random().toString(36).slice(2, 6)})`;
    const insertedText = `${prefix}${placeholderToken}\n`;

    view.dispatch({
      changes: { from: pos, to, insert: insertedText },
      selection: { anchor: pos + insertedText.length },
      scrollIntoView: true,
    });

    try {
      const uploaded = await uploadImageBlob(blob, filename);
      const latestView = viewRef.current;
      if (!latestView) return;
      const docText = latestView.state.doc.toString();
      const idx = docText.indexOf(placeholderToken);
      const md = `![${uploaded.alt}](${uploaded.url})`;
      if (idx !== -1) {
        latestView.dispatch({
          changes: {
            from: idx,
            to: idx + placeholderToken.length,
            insert: md,
          },
          selection: { anchor: Math.min(latestView.state.doc.length, idx + md.length + 1) },
        });
      }
    } catch (err) {
      const latestView = viewRef.current;
      if (latestView) {
        const docText = latestView.state.doc.toString();
        const idx = docText.indexOf(placeholderToken);
        if (idx !== -1) {
          latestView.dispatch({
            changes: { from: idx, to: idx + placeholderToken.length, insert: "" },
          });
        }
      }
      if ((err as Error)?.message !== "unauthorized") {
        onNotifyRef.current?.("Could not upload image. Try a smaller PNG/JPEG/WebP.");
      }
    }
  };

  const buildExtensions = () => [
    history(),
    bracketMatching(),
    search({ top: true }),
    highlightActiveLine(),
    highlightActiveLineGutter(),
    markdown({ base: markdownLanguage }),
    syntaxHighlighting(notebookHighlightStyle),
    notebookBaseTheme,
    liveMarkdownExtension(),
    EditorView.domEventHandlers({
      paste(event) {
        const items = event.clipboardData?.items;
        if (!items) return false;
        for (const item of Array.from(items)) {
          if (item.type.startsWith("image/")) {
            const file = item.getAsFile();
            if (file) {
              event.preventDefault();
              void uploadAndInsertAt(file, file.name || "pasted-image");
              return true;
            }
          }
        }
        return false;
      },
      drop(event, view) {
        const files = event.dataTransfer?.files;
        if (!files || files.length === 0) return false;
        const imageFiles = Array.from(files).filter(f =>
          f.type.startsWith("image/"),
        );
        if (imageFiles.length === 0) return false;
        event.preventDefault();
        const dropPos =
          view.posAtCoords({ x: event.clientX, y: event.clientY }) ??
          view.state.selection.main.from;
        for (const imgFile of imageFiles) {
          void uploadAndInsertAt(imgFile, imgFile.name, dropPos);
        }
        return true;
      },
    }),
    placeholder("Start writing… First line becomes the title. Supports Markdown, tables, ```code```, and pasted images."),
    liveCompRef.current.of(
      liveMarkdownConfigFacet.of({
        enabled: liveMarkdown,
        codeLineNumbers,
        noteTitle,
        onOpenImageLightbox: from => onOpenImageLightboxRef.current(from),
        onImageContextMenu: target => onImageContextMenuRef.current(target),
      }),
    ),
    lineNumCompRef.current.of(showLineNumbers ? lineNumbers() : []),
    wrapCompRef.current.of(wordWrap ? EditorView.lineWrapping : []),
    tabCompRef.current.of([
      EditorState.tabSize.of(tabSize),
      indentUnit.of(" ".repeat(tabSize)),
    ]),
    spellCompRef.current.of(
      EditorView.contentAttributes.of({
        spellcheck: spellCheck ? "true" : "false",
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
      extensions: buildExtensions(),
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
      extensions: buildExtensions(),
    });
    view.setState(nextState);
    emitStats(view.state);
    view.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [noteId]);

  // Sync external content updates (remote sync or restored version)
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

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: liveCompRef.current.reconfigure(
        liveMarkdownConfigFacet.of({
          enabled: liveMarkdown,
          codeLineNumbers,
          noteTitle,
          onOpenImageLightbox: from => onOpenImageLightboxRef.current(from),
          onImageContextMenu: target => onImageContextMenuRef.current(target),
        }),
      ),
    });
  }, [liveMarkdown, codeLineNumbers, noteTitle]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: lineNumCompRef.current.reconfigure(
        showLineNumbers ? lineNumbers() : [],
      ),
    });
  }, [showLineNumbers]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: wrapCompRef.current.reconfigure(
        wordWrap ? EditorView.lineWrapping : [],
      ),
    });
  }, [wordWrap]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: tabCompRef.current.reconfigure([
        EditorState.tabSize.of(tabSize),
        indentUnit.of(" ".repeat(tabSize)),
      ]),
    });
  }, [tabSize]);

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

  const insertSnippet = (text: string, cursorOffset?: number) => {
    const view = viewRef.current;
    if (!view) return;
    const { from, to } = view.state.selection.main;
    const anchor = from + (cursorOffset ?? text.length);
    view.dispatch({
      changes: { from, to, insert: text },
      selection: { anchor },
      scrollIntoView: true,
    });
    view.focus();
  };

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
    insertText: insertSnippet,
    insertTableTemplate: () => {
      const view = viewRef.current;
      if (!view) return;
      const line = view.state.doc.lineAt(view.state.selection.main.from);
      const prefix = line.text.trim().length > 0 ? "\n\n" : "";
      const template = `${prefix}| Column 1 | Column 2 | Column 3 |\n| --- | --- | --- |\n| Value 1 | Value 2 | Value 3 |\n| Value 4 | Value 5 | Value 6 |\n`;
      insertSnippet(template, prefix.length + 2);
    },
    insertCodeBlockTemplate: () => {
      const view = viewRef.current;
      if (!view) return;
      const line = view.state.doc.lineAt(view.state.selection.main.from);
      const prefix = line.text.trim().length > 0 ? "\n\n" : "";
      const template = `${prefix}\`\`\`ts\n\n\`\`\`\n`;
      insertSnippet(template, prefix.length + 3);
    },
    insertUploadedImage: async (blob: Blob, filename?: string) => {
      await uploadAndInsertAt(blob, filename);
    },
    replaceRangeWithText: (from: number, to: number, text: string) => {
      const view = viewRef.current;
      if (!view) return;
      const len = view.state.doc.length;
      const safeFrom = Math.max(0, Math.min(from, len));
      const safeTo = Math.max(safeFrom, Math.min(to, len));
      view.dispatch({
        changes: { from: safeFrom, to: safeTo, insert: text },
      });
    },
    focusPosition: (pos: number) => {
      const view = viewRef.current;
      if (!view) return;
      const safePos = Math.max(0, Math.min(pos, view.state.doc.length));
      view.dispatch({
        selection: { anchor: safePos },
        scrollIntoView: true,
      });
      view.focus();
    },
    focus: () => {
      viewRef.current?.focus();
    },
  }));

  const lineHeight = Math.round(fontSize * 1.68);

  return (
    <div
      className={`editor-wrapper ${showLineNumbers ? "editor-has-gutter" : "editor-no-gutter"} ${showRuledLines ? "editor-ruled" : "editor-unruled"}`}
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
