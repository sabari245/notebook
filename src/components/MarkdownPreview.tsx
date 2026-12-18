import { useMemo, type ReactNode } from "react";
import { marked, type Token, type Tokens } from "marked";
import { CodeBlock } from "./CodeBlock";
import { InteractiveTable } from "./InteractiveTable";
import { renderInlineMarkdown, sanitizeHtml } from "../utils/markdown";

type MarkdownPreviewProps = {
  content: string;
  noteTitle: string;
  fontSize: number;
  showCodeLineNumbers: boolean;
  onToggleTask: (taskIndex: number) => void;
};

type RenderCtx = {
  tableIndex: number;
  taskIndex: number;
  noteTitle: string;
  showCodeLineNumbers: boolean;
  onToggleTask: (taskIndex: number) => void;
};

function renderTokens(tokens: Token[], ctx: RenderCtx, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]!;
    const key = `${keyPrefix}-${i}`;

    switch (token.type) {
      case "space":
        break;

      case "heading": {
        const heading = token as Tokens.Heading;
        const depth = Math.min(6, Math.max(1, heading.depth));
        const html = renderInlineMarkdown(heading.text);
        const Tag = `h${depth}` as "h1" | "h2" | "h3" | "h4" | "h5" | "h6";
        nodes.push(
          <Tag
            key={key}
            className={`md-h md-h${depth}`}
            dangerouslySetInnerHTML={{ __html: html }}
          />,
        );
        break;
      }

      case "paragraph": {
        const para = token as Tokens.Paragraph;
        const html = renderInlineMarkdown(para.text);
        nodes.push(
          <p
            key={key}
            className="md-p"
            dangerouslySetInnerHTML={{ __html: html }}
          />,
        );
        break;
      }

      case "text": {
        const textTok = token as Tokens.Text;
        if (textTok.tokens && textTok.tokens.length > 0) {
          const html = renderInlineMarkdown(textTok.text);
          nodes.push(
            <span key={key} dangerouslySetInnerHTML={{ __html: html }} />,
          );
        } else {
          nodes.push(
            <span
              key={key}
              dangerouslySetInnerHTML={{ __html: renderInlineMarkdown(textTok.text) }}
            />,
          );
        }
        break;
      }

      case "code": {
        const codeTok = token as Tokens.Code;
        nodes.push(
          <CodeBlock
            key={key}
            code={codeTok.text}
            lang={codeTok.lang}
            defaultShowLineNumbers={ctx.showCodeLineNumbers}
          />,
        );
        break;
      }

      case "table": {
        const tableTok = token as Tokens.Table;
        const currentTableIdx = ctx.tableIndex++;
        nodes.push(
          <InteractiveTable
            key={`${key}-tbl-${currentTableIdx}`}
            token={tableTok}
            tableIndex={currentTableIdx}
            noteTitle={ctx.noteTitle}
          />,
        );
        break;
      }

      case "blockquote": {
        const bq = token as Tokens.Blockquote;
        nodes.push(
          <blockquote key={key} className="md-blockquote">
            {renderTokens(bq.tokens, ctx, `${key}-bq`)}
          </blockquote>,
        );
        break;
      }

      case "list": {
        const list = token as Tokens.List;
        const ListTag = list.ordered ? "ol" : "ul";
        const hasTasks = list.items.some(item => item.task);
        nodes.push(
          <ListTag
            key={key}
            start={list.ordered && typeof list.start === "number" ? list.start : undefined}
            className={`md-list ${list.ordered ? "md-list-ol" : "md-list-ul"} ${hasTasks ? "md-list-task" : ""}`}
          >
            {list.items.map((item, itemIdx) => {
              const itemKey = `${key}-li-${itemIdx}`;
              const isTask = Boolean(item.task);
              const thisTaskIndex = isTask ? ctx.taskIndex++ : -1;

              // Filter out the leading checkbox token from marked's item tokens when rendering our own interactive checkbox
              const childTokens = item.tokens.filter(t => t.type !== "checkbox");

              return (
                <li
                  key={itemKey}
                  className={`md-li ${isTask ? "md-li-task" : ""} ${isTask && item.checked ? "md-li-task-done" : ""}`}
                >
                  {isTask && (
                    <input
                      type="checkbox"
                      className="md-task-checkbox"
                      checked={Boolean(item.checked)}
                      onChange={() => ctx.onToggleTask(thisTaskIndex)}
                      aria-label={`Toggle task ${thisTaskIndex + 1}`}
                    />
                  )}
                  <div className="md-li-body">
                    {renderTokens(childTokens, ctx, itemKey)}
                  </div>
                </li>
              );
            })}
          </ListTag>,
        );
        break;
      }

      case "hr":
        nodes.push(<hr key={key} className="md-hr" />);
        break;

      case "html": {
        const htmlTok = token as Tokens.HTML;
        const safe = sanitizeHtml(htmlTok.text);
        if (safe.trim()) {
          nodes.push(
            <div
              key={key}
              className="md-html"
              dangerouslySetInnerHTML={{ __html: safe }}
            />,
          );
        }
        break;
      }

      default:
        break;
    }
  }

  return nodes;
}

export function MarkdownPreview({
  content,
  noteTitle,
  fontSize,
  showCodeLineNumbers,
  onToggleTask,
}: MarkdownPreviewProps) {
  const tokens = useMemo(
    () => marked.lexer(content, { gfm: true, breaks: false }),
    [content],
  );

  const rendered = useMemo(() => {
    const ctx: RenderCtx = {
      tableIndex: 0,
      taskIndex: 0,
      noteTitle,
      showCodeLineNumbers,
      onToggleTask,
    };
    return renderTokens(tokens, ctx, "root");
  }, [tokens, noteTitle, showCodeLineNumbers, onToggleTask]);

  return (
    <div
      className="md-preview-scroll"
      style={{ "--preview-font-size": `${fontSize}px` } as React.CSSProperties}
    >
      <article className="md-preview">
        {content.trim().length === 0 ? (
          <p className="md-empty-hint">
            Start writing Markdown — headings, tables, checklists, and fenced code blocks render live here.
          </p>
        ) : (
          rendered
        )}
      </article>
    </div>
  );
}
