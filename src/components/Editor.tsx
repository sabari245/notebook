import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef } from "react";
import { countChars, countWords, getLineColumn } from "../utils/textStats";

export type EditorHandle = {
  getTextarea: () => HTMLTextAreaElement | null;
};

type EditorProps = {
  content: string;
  onChange: (value: string) => void;
  fontSize: number;
  spellCheck: boolean;
  onCursorChange: (line: number, column: number, chars: number, words: number) => void;
  noteId: string;
};

export const Editor = forwardRef<EditorHandle, EditorProps>(function Editor(
  { content, onChange, fontSize, spellCheck, onCursorChange, noteId },
  ref,
) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useImperativeHandle(ref, () => ({
    getTextarea: () => textareaRef.current,
  }));

  const updateStats = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    const pos = el.selectionStart;
    const { line, column } = getLineColumn(content, pos);
    onCursorChange(line, column, countChars(content), countWords(content));
  }, [content, onCursorChange]);

  useEffect(() => {
    textareaRef.current?.focus();
    updateStats();
  }, [noteId, updateStats]);

  const lineHeight = Math.round(fontSize * 1.625);

  useEffect(() => {
    const wrapper = textareaRef.current?.parentElement;
    if (!wrapper) return;
    wrapper.style.setProperty("--editor-font-size", `${fontSize}px`);
    wrapper.style.setProperty("--editor-line-height", `${lineHeight}px`);
  }, [fontSize, lineHeight]);

  return (
    <div
      className="editor-wrapper"
      style={
        {
          "--editor-font-size": `${fontSize}px`,
          "--editor-line-height": `${lineHeight}px`,
        } as React.CSSProperties
      }
    >
      <div className="editor-margin" aria-hidden="true" />
      <textarea
        ref={textareaRef}
        className="editor-textarea"
        value={content}
        onChange={e => {
          onChange(e.target.value);
          requestAnimationFrame(updateStats);
        }}
        onSelect={updateStats}
        onKeyUp={updateStats}
        onClick={updateStats}
        spellCheck={spellCheck}
        aria-label="Note editor"
      />
    </div>
  );
});
