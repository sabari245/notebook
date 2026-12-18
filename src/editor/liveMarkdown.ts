import {
  Facet,
  StateField,
  type EditorState,
  type Extension,
  type Range,
} from "@codemirror/state";
import {
  Decoration,
  EditorView,
  WidgetType,
  type DecorationSet,
} from "@codemirror/view";
import { syntaxTree } from "@codemirror/language";
import { marked, type Tokens } from "marked";
import {
  highlightCode,
  renderInlineMarkdown,
  tableToCsv,
  tableToMarkdown,
} from "../utils/markdown";
import { isAllowedImageSrc } from "../utils/images";
import type { ImageContextTarget } from "../components/ImageContextMenu";

export interface LiveMarkdownConfig {
  enabled: boolean;
  codeLineNumbers: boolean;
  noteTitle: string;
  onOpenImageLightbox?: (imageFrom: number) => void;
  onImageContextMenu?: (target: ImageContextTarget) => void;
}

export const liveMarkdownConfigFacet = Facet.define<
  LiveMarkdownConfig,
  LiveMarkdownConfig
>({
  combine(values) {
    return (
      values[values.length - 1] ?? {
        enabled: true,
        codeLineNumbers: true,
        noteTitle: "note",
      }
    );
  },
});

const MIN_COL_WIDTH = 72;

// Persist resized column widths per table signature while the session is open
const persistedTableWidths = new Map<string, Record<number, number>>();

function stripForSort(text: string): string {
  return text.replace(/[`*_~[\]()]/g, "").trim();
}

function selectionIntersects(
  state: EditorState,
  from: number,
  to: number,
): boolean {
  for (const range of state.selection.ranges) {
    if (range.from <= to && range.to >= from) {
      return true;
    }
  }
  return false;
}

function cursorOnLine(state: EditorState, pos: number): boolean {
  const line = state.doc.lineAt(pos);
  return selectionIntersects(state, line.from, line.to);
}

function createActionButton(
  label: string,
  title: string,
  onClick: (btn: HTMLButtonElement) => void,
  extraClass = "",
): HTMLButtonElement {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = `md-action-btn ${extraClass}`.trim();
  btn.title = title;
  btn.textContent = label;
  btn.addEventListener("mousedown", e => {
    e.preventDefault();
    e.stopPropagation();
  });
  btn.addEventListener("click", e => {
    e.preventDefault();
    e.stopPropagation();
    onClick(btn);
  });
  return btn;
}

class CheckboxWidget extends WidgetType {
  constructor(
    readonly checked: boolean,
    readonly from: number,
    readonly to: number,
  ) {
    super();
  }

  override eq(other: CheckboxWidget): boolean {
    return (
      other.checked === this.checked &&
      other.from === this.from &&
      other.to === this.to
    );
  }

  override toDOM(view: EditorView): HTMLElement {
    const input = document.createElement("input");
    input.type = "checkbox";
    input.className = "cm-live-checkbox";
    input.checked = this.checked;
    input.setAttribute("aria-label", this.checked ? "Mark incomplete" : "Mark complete");

    input.addEventListener("mousedown", e => {
      e.preventDefault();
      e.stopPropagation();
    });
    input.addEventListener("click", e => {
      e.preventDefault();
      e.stopPropagation();
      const replacement = this.checked ? "[ ]" : "[x]";
      view.dispatch({
        changes: { from: this.from, to: this.to, insert: replacement },
      });
    });

    return input;
  }

  override ignoreEvent(): boolean {
    return true;
  }
}

class HorizontalRuleWidget extends WidgetType {
  override eq(): boolean {
    return true;
  }

  override toDOM(): HTMLElement {
    const wrap = document.createElement("div");
    wrap.className = "cm-live-hr-wrap";
    const hr = document.createElement("hr");
    hr.className = "md-hr cm-live-hr";
    wrap.appendChild(hr);
    return wrap;
  }
}

class ImageWidget extends WidgetType {
  constructor(
    readonly alt: string,
    readonly src: string,
    readonly from: number,
    readonly to: number,
    readonly isBlock: boolean,
  ) {
    super();
  }

  override eq(other: ImageWidget): boolean {
    return (
      other.alt === this.alt &&
      other.src === this.src &&
      other.from === this.from &&
      other.to === this.to &&
      other.isBlock === this.isBlock
    );
  }

  override toDOM(view: EditorView): HTMLElement {
    const wrap = document.createElement(this.isBlock ? "div" : "span");
    wrap.className = this.isBlock
      ? "cm-live-block-wrap cm-live-image-block"
      : "cm-live-image-inline";

    const figure = document.createElement("figure");
    figure.className = "cm-live-image-card";

    const img = document.createElement("img");
    img.src = this.src;
    img.alt = this.alt;
    img.loading = "lazy";
    img.decoding = "async";
    img.draggable = false;
    img.className = "cm-live-image-el";
    img.title = "Click to open viewer · Right-click to replace or edit";

    img.addEventListener("mousedown", e => {
      if (e.button === 0) {
        e.preventDefault();
        e.stopPropagation();
      }
    });

    img.addEventListener("click", e => {
      e.preventDefault();
      e.stopPropagation();
      const cfg = view.state.facet(liveMarkdownConfigFacet);
      cfg.onOpenImageLightbox?.(this.from);
    });

    figure.addEventListener("contextmenu", e => {
      e.preventDefault();
      e.stopPropagation();
      const cfg = view.state.facet(liveMarkdownConfigFacet);
      cfg.onImageContextMenu?.({
        x: e.clientX,
        y: e.clientY,
        alt: this.alt,
        src: this.src,
        from: this.from,
        to: this.to,
      });
    });

    figure.appendChild(img);

    if (this.alt && this.alt.toLowerCase() !== "image") {
      const caption = document.createElement("figcaption");
      caption.className = "cm-live-image-caption";
      caption.textContent = this.alt;
      figure.appendChild(caption);
    }

    wrap.appendChild(figure);
    return wrap;
  }

  override ignoreEvent(): boolean {
    return true;
  }
}

class CodeBlockWidget extends WidgetType {
  constructor(
    readonly rawMarkdown: string,
    readonly code: string,
    readonly lang: string,
    readonly showLineNumbers: boolean,
    readonly blockFrom: number,
    readonly blockTo: number,
  ) {
    super();
  }

  override eq(other: CodeBlockWidget): boolean {
    return (
      other.rawMarkdown === this.rawMarkdown &&
      other.showLineNumbers === this.showLineNumbers &&
      other.blockFrom === this.blockFrom &&
      other.blockTo === this.blockTo
    );
  }

  override toDOM(view: EditorView): HTMLElement {
    const container = document.createElement("div");
    container.className = "cm-live-block-wrap";

    const card = document.createElement("div");
    card.className = "md-code-block cm-live-code-card";

    const { html, language } = highlightCode(this.code, this.lang);
    const lines = this.code.split("\n");
    let showNumbers = this.showLineNumbers;

    const header = document.createElement("div");
    header.className = "md-code-header";

    const langBadge = document.createElement("span");
    langBadge.className = "md-code-lang";
    langBadge.textContent = language;
    header.appendChild(langBadge);

    const actions = document.createElement("div");
    actions.className = "md-code-actions";

    const enterEdit = () => {
      const firstCodeLine = view.state.doc.lineAt(this.blockFrom);
      const nextLinePos =
        firstCodeLine.to + 1 <= this.blockTo
          ? firstCodeLine.to + 1
          : this.blockFrom;
      view.dispatch({
        selection: { anchor: nextLinePos },
        scrollIntoView: true,
      });
      view.focus();
    };

    const gutter = document.createElement("div");
    gutter.className = "md-code-gutter";
    gutter.setAttribute("aria-hidden", "true");
    lines.forEach((_, idx) => {
      const span = document.createElement("span");
      span.className = "md-code-line-num";
      span.textContent = String(idx + 1);
      gutter.appendChild(span);
    });
    if (!showNumbers) {
      gutter.style.display = "none";
    }

    const linesBtn = createActionButton(
      "Lines",
      "Toggle code line numbers",
      btn => {
        showNumbers = !showNumbers;
        gutter.style.display = showNumbers ? "flex" : "none";
        btn.classList.toggle("md-action-btn-active", showNumbers);
      },
      showNumbers ? "md-action-btn-active" : "",
    );

    const copyBtn = createActionButton("Copy", "Copy code", btn => {
      void navigator.clipboard.writeText(this.code).then(() => {
        btn.textContent = "Copied";
        btn.classList.add("md-action-btn-ok");
        setTimeout(() => {
          btn.textContent = "Copy";
          btn.classList.remove("md-action-btn-ok");
        }, 1500);
      });
    });

    const editBtn = createActionButton("Edit", "Edit code block", enterEdit);

    actions.appendChild(linesBtn);
    actions.appendChild(copyBtn);
    actions.appendChild(editBtn);
    header.appendChild(actions);

    const scroll = document.createElement("div");
    scroll.className = "md-code-scroll";
    scroll.addEventListener("dblclick", e => {
      e.preventDefault();
      e.stopPropagation();
      enterEdit();
    });

    const pre = document.createElement("pre");
    pre.className = "md-code-pre";
    const codeEl = document.createElement("code");
    codeEl.className = `hljs language-${language}`;
    codeEl.innerHTML = html;
    pre.appendChild(codeEl);

    scroll.appendChild(gutter);
    scroll.appendChild(pre);

    card.appendChild(header);
    card.appendChild(scroll);
    container.appendChild(card);

    return container;
  }

  override ignoreEvent(): boolean {
    return true;
  }
}

class TableWidget extends WidgetType {
  constructor(
    readonly rawMarkdown: string,
    readonly token: Tokens.Table,
    readonly noteTitle: string,
    readonly blockFrom: number,
    readonly blockTo: number,
  ) {
    super();
  }

  override eq(other: TableWidget): boolean {
    return (
      other.rawMarkdown === this.rawMarkdown &&
      other.noteTitle === this.noteTitle &&
      other.blockFrom === this.blockFrom &&
      other.blockTo === this.blockTo
    );
  }

  override toDOM(view: EditorView): HTMLElement {
    const container = document.createElement("div");
    container.className = "cm-live-block-wrap";

    const headers = this.token.header.map(c => c.text);
    const alignments = this.token.align;
    const baseRows = this.token.rows.map(r => r.map(c => c.text));
    const widthKey = `${this.noteTitle}::${headers.join("|")}`;

    let colWidths: Record<number, number> = {
      ...(persistedTableWidths.get(widthKey) ?? {}),
    };
    let sortState: { col: number; dir: "asc" | "desc" } | null = null;

    const getSortedRows = (): string[][] => {
      if (!sortState) return baseRows;
      const { col, dir } = sortState;
      const factor = dir === "asc" ? 1 : -1;
      return [...baseRows].sort((a, b) => {
        const av = stripForSort(a[col] ?? "");
        const bv = stripForSort(b[col] ?? "");
        const an = Number(av.replace(/,/g, ""));
        const bn = Number(bv.replace(/,/g, ""));
        if (av !== "" && bv !== "" && !Number.isNaN(an) && !Number.isNaN(bn)) {
          return (an - bn) * factor;
        }
        return (
          av.localeCompare(bv, undefined, { numeric: true, sensitivity: "base" }) *
          factor
        );
      });
    };

    const enterEdit = (rowOffset = 0) => {
      const startLine = view.state.doc.lineAt(this.blockFrom);
      const targetLineNumber = Math.min(
        view.state.doc.lineAt(this.blockTo).number,
        startLine.number + rowOffset,
      );
      const targetPos = view.state.doc.line(targetLineNumber).from;
      view.dispatch({
        selection: { anchor: targetPos },
        scrollIntoView: true,
      });
      view.focus();
    };

    const card = document.createElement("div");
    card.className = "md-table-card cm-live-table-card";

    const toolbar = document.createElement("div");
    toolbar.className = "md-table-toolbar";

    const meta = document.createElement("span");
    meta.className = "md-table-meta";
    meta.textContent = `${baseRows.length} ${baseRows.length === 1 ? "row" : "rows"} × ${headers.length} ${headers.length === 1 ? "col" : "cols"}`;
    toolbar.appendChild(meta);

    const actions = document.createElement("div");
    actions.className = "md-table-actions";

    const resetBtn = createActionButton("Reset", "Reset column widths", () => {
      colWidths = {};
      persistedTableWidths.delete(widthKey);
      renderTableBody();
    });

    const copyMdBtn = createActionButton(
      "Copy MD",
      "Copy table as Markdown",
      btn => {
        const md = tableToMarkdown(headers, alignments, getSortedRows());
        void navigator.clipboard.writeText(md).then(() => {
          btn.textContent = "Copied MD";
          btn.classList.add("md-action-btn-ok");
          setTimeout(() => {
            btn.textContent = "Copy MD";
            btn.classList.remove("md-action-btn-ok");
          }, 1500);
        });
      },
    );

    const copyCsvBtn = createActionButton(
      "Copy CSV",
      "Copy table as CSV",
      btn => {
        const csv = tableToCsv(headers, getSortedRows());
        void navigator.clipboard.writeText(csv).then(() => {
          btn.textContent = "Copied CSV";
          btn.classList.add("md-action-btn-ok");
          setTimeout(() => {
            btn.textContent = "Copy CSV";
            btn.classList.remove("md-action-btn-ok");
          }, 1500);
        });
      },
    );

    const exportCsvBtn = createActionButton(
      "Export CSV",
      "Download table as CSV",
      () => {
        const csv = tableToCsv(headers, getSortedRows());
        const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const slug =
          this.noteTitle
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-|-$/g, "") || "table";
        const a = document.createElement("a");
        a.href = url;
        a.download = `${slug}-table.csv`;
        a.click();
        URL.revokeObjectURL(url);
      },
    );

    const editBtn = createActionButton("Edit", "Edit table Markdown", () =>
      enterEdit(0),
    );

    actions.appendChild(resetBtn);
    actions.appendChild(copyMdBtn);
    actions.appendChild(copyCsvBtn);
    actions.appendChild(exportCsvBtn);
    actions.appendChild(editBtn);
    toolbar.appendChild(actions);

    const scroll = document.createElement("div");
    scroll.className = "md-table-scroll";

    const renderTableBody = () => {
      scroll.innerHTML = "";
      const hasCustom = Object.keys(colWidths).length > 0;
      resetBtn.style.display = hasCustom ? "inline-flex" : "none";

      const table = document.createElement("table");
      table.className = `md-table ${hasCustom ? "md-table-fixed" : ""}`;
      if (hasCustom) {
        const totalWidth = headers.reduce(
          (sum, _, idx) => sum + (colWidths[idx] ?? 140),
          0,
        );
        table.style.width = `${totalWidth}px`;
        const colgroup = document.createElement("colgroup");
        headers.forEach((_, idx) => {
          const col = document.createElement("col");
          col.style.width = `${colWidths[idx] ?? 140}px`;
          colgroup.appendChild(col);
        });
        table.appendChild(colgroup);
      }

      const thead = document.createElement("thead");
      const headRow = document.createElement("tr");
      const thElements: HTMLTableCellElement[] = [];

      headers.forEach((headerText, colIdx) => {
        const th = document.createElement("th");
        th.className = "md-table-th";
        const align = alignments[colIdx];
        if (align) th.style.textAlign = align;
        thElements.push(th);

        const sortBtn = document.createElement("button");
        sortBtn.type = "button";
        sortBtn.className = "md-table-sort-btn";
        sortBtn.title = "Click to sort column";

        const labelSpan = document.createElement("span");
        labelSpan.className = "md-table-cell-content";
        labelSpan.innerHTML = renderInlineMarkdown(headerText);
        sortBtn.appendChild(labelSpan);

        if (sortState?.col === colIdx) {
          const arrow = document.createElement("span");
          arrow.className = "md-sort-arrow";
          arrow.textContent = sortState.dir === "asc" ? "↑" : "↓";
          sortBtn.appendChild(arrow);
        }

        sortBtn.addEventListener("mousedown", e => {
          e.preventDefault();
          e.stopPropagation();
        });
        sortBtn.addEventListener("click", e => {
          e.preventDefault();
          e.stopPropagation();
          if (!sortState || sortState.col !== colIdx) {
            sortState = { col: colIdx, dir: "asc" };
          } else if (sortState.dir === "asc") {
            sortState = { col: colIdx, dir: "desc" };
          } else {
            sortState = null;
          }
          renderTableBody();
        });

        const resizer = document.createElement("div");
        resizer.className = "md-col-resizer";
        resizer.setAttribute("role", "separator");
        resizer.setAttribute("aria-orientation", "vertical");
        resizer.setAttribute("aria-label", `Resize column ${colIdx + 1}`);

        resizer.addEventListener("pointerdown", e => {
          e.preventDefault();
          e.stopPropagation();
          resizer.setPointerCapture(e.pointerId);

          const snapshot: Record<number, number> = { ...colWidths };
          thElements.forEach((el, idx) => {
            if (snapshot[idx] == null) {
              snapshot[idx] = Math.max(
                MIN_COL_WIDTH,
                Math.round(el.getBoundingClientRect().width || 140),
              );
            }
          });
          colWidths = snapshot;
          const startX = e.clientX;
          const startWidth = snapshot[colIdx] ?? 140;
          resizer.classList.add("md-col-resizer-active");

          // Ensure table switches into fixed layout immediately during drag
          table.classList.add("md-table-fixed");
          let colgroup = table.querySelector("colgroup");
          if (!colgroup) {
            colgroup = document.createElement("colgroup");
            headers.forEach((_, idx) => {
              const col = document.createElement("col");
              col.style.width = `${colWidths[idx] ?? 140}px`;
              colgroup!.appendChild(col);
            });
            table.insertBefore(colgroup, table.firstChild);
          }
          const cols = Array.from(colgroup.querySelectorAll("col"));

          const applyLiveWidths = () => {
            let total = 0;
            cols.forEach((colEl, idx) => {
              const w = colWidths[idx] ?? 140;
              colEl.style.width = `${w}px`;
              total += w;
            });
            table.style.width = `${total}px`;
            resetBtn.style.display = "inline-flex";
          };
          applyLiveWidths();

          const onMove = (moveEvent: PointerEvent) => {
            const nextW = Math.max(
              MIN_COL_WIDTH,
              Math.round(startWidth + (moveEvent.clientX - startX)),
            );
            colWidths[colIdx] = nextW;
            applyLiveWidths();
          };

          const onUp = () => {
            resizer.classList.remove("md-col-resizer-active");
            persistedTableWidths.set(widthKey, { ...colWidths });
            window.removeEventListener("pointermove", onMove);
            window.removeEventListener("pointerup", onUp);
            window.removeEventListener("pointercancel", onUp);
          };

          window.addEventListener("pointermove", onMove);
          window.addEventListener("pointerup", onUp);
          window.addEventListener("pointercancel", onUp);
        });

        resizer.addEventListener("dblclick", e => {
          e.preventDefault();
          e.stopPropagation();
          delete colWidths[colIdx];
          if (Object.keys(colWidths).length === 0) {
            persistedTableWidths.delete(widthKey);
          } else {
            persistedTableWidths.set(widthKey, { ...colWidths });
          }
          renderTableBody();
        });

        th.appendChild(sortBtn);
        th.appendChild(resizer);
        headRow.appendChild(th);
      });

      thead.appendChild(headRow);
      table.appendChild(thead);

      const tbody = document.createElement("tbody");
      const rows = getSortedRows();
      rows.forEach((row, rowIdx) => {
        const tr = document.createElement("tr");
        tr.addEventListener("dblclick", e => {
          e.preventDefault();
          e.stopPropagation();
          enterEdit(rowIdx + 2);
        });
        headers.forEach((_, colIdx) => {
          const td = document.createElement("td");
          td.className = "md-table-td";
          const align = alignments[colIdx];
          if (align) td.style.textAlign = align;
          const cellDiv = document.createElement("div");
          cellDiv.className = "md-table-cell-content";
          cellDiv.innerHTML = renderInlineMarkdown(row[colIdx] ?? "");
          td.appendChild(cellDiv);
          tr.appendChild(td);
        });
        tbody.appendChild(tr);
      });

      table.appendChild(tbody);
      scroll.appendChild(table);
    };

    renderTableBody();

    card.appendChild(toolbar);
    card.appendChild(scroll);
    container.appendChild(card);

    return container;
  }

  override ignoreEvent(): boolean {
    return true;
  }
}

function parseTableToken(markdownText: string): Tokens.Table | null {
  try {
    const tokens = marked.lexer(markdownText, { gfm: true, breaks: false });
    const first = tokens.find(t => t.type === "table") as Tokens.Table | undefined;
    return first ?? null;
  } catch {
    return null;
  }
}

function parseFencedCode(raw: string): { lang: string; code: string } {
  const lines = raw.split("\n");
  const openLine = lines[0] ?? "";
  const langMatch = openLine.match(/^\s*(?:`{3,}|~{3,})\s*([^\s`~]*)/);
  const lang = langMatch?.[1] ?? "";
  const hasClosingFence =
    lines.length >= 2 && /^\s*(?:`{3,}|~{3,})\s*$/.test(lines[lines.length - 1] ?? "");
  const bodyLines = lines.slice(1, hasClosingFence ? -1 : undefined);
  return { lang, code: bodyLines.join("\n") };
}

function buildLiveDecorations(state: EditorState): DecorationSet {
  const config = state.facet(liveMarkdownConfigFacet);
  if (!config.enabled) {
    return Decoration.none;
  }

  const decorations: Range<Decoration>[] = [];
  const doc = state.doc;
  const hiddenBlocks: Array<{ from: number; to: number }> = [];

  const isInsideHiddenBlock = (from: number, to: number) =>
    hiddenBlocks.some(b => from >= b.from && to <= b.to);

  // Pass 1: Walk syntax tree for block replacements (Tables, FencedCode, HorizontalRule) and structural styling
  syntaxTree(state).iterate({
    enter(node) {
      const { from, to, name } = node;

      if (isInsideHiddenBlock(from, to)) {
        return false;
      }

      // Fenced code blocks -> live highlighted CodeBlockWidget when cursor is outside
      if (name === "FencedCode") {
        const raw = doc.sliceString(from, to);
        const hasClosing = /\n\s*(?:`{3,}|~{3,})\s*$/.test(raw);
        if (hasClosing && !selectionIntersects(state, from, to)) {
          const { lang, code } = parseFencedCode(raw);
          hiddenBlocks.push({ from, to });
          decorations.push(
            Decoration.replace({
              block: true,
              widget: new CodeBlockWidget(
                raw,
                code,
                lang,
                config.codeLineNumbers,
                from,
                to,
              ),
            }).range(from, to),
          );
          return false;
        }

        // Cursor is inside: apply subtle editing background to all lines of the code block
        const startLine = doc.lineAt(from).number;
        const endLine = doc.lineAt(to).number;
        for (let ln = startLine; ln <= endLine; ln++) {
          decorations.push(
            Decoration.line({ class: "cm-live-raw-block" }).range(
              doc.line(ln).from,
            ),
          );
        }
        return false;
      }

      // GFM Tables -> live Interactive TableWidget when cursor is outside
      if (name === "Table") {
        if (!selectionIntersects(state, from, to)) {
          const raw = doc.sliceString(from, to);
          const tableToken = parseTableToken(raw);
          if (tableToken) {
            hiddenBlocks.push({ from, to });
            decorations.push(
              Decoration.replace({
                block: true,
                widget: new TableWidget(
                  raw,
                  tableToken,
                  config.noteTitle,
                  from,
                  to,
                ),
              }).range(from, to),
            );
            return false;
          }
        }

        const startLine = doc.lineAt(from).number;
        const endLine = doc.lineAt(to).number;
        for (let ln = startLine; ln <= endLine; ln++) {
          decorations.push(
            Decoration.line({ class: "cm-live-raw-block" }).range(
              doc.line(ln).from,
            ),
          );
        }
        return false;
      }

      // Horizontal Rule -> clean divider widget when cursor is not on that line
      if (name === "HorizontalRule") {
        if (!cursorOnLine(state, from)) {
          hiddenBlocks.push({ from, to });
          decorations.push(
            Decoration.replace({
              block: true,
              widget: new HorizontalRuleWidget(),
            }).range(from, to),
          );
          return false;
        }
      }

      // ATX Headings (# to ######)
      if (name.startsWith("ATXHeading") && name.length === 11) {
        const level = Number(name[10]);
        if (level >= 1 && level <= 6) {
          const line = doc.lineAt(from);
          decorations.push(
            Decoration.line({ class: `cm-live-h cm-live-h${level}` }).range(
              line.from,
            ),
          );
          if (!cursorOnLine(state, from)) {
            const headerMark = node.node.getChild("HeaderMark");
            if (headerMark) {
              let hideEnd = headerMark.to;
              if (
                hideEnd < line.to &&
                doc.sliceString(hideEnd, hideEnd + 1) === " "
              ) {
                hideEnd += 1;
              }
              if (hideEnd > headerMark.from) {
                decorations.push(
                  Decoration.replace({}).range(headerMark.from, hideEnd),
                );
              }
            }
          }
        }
      }

      // Blockquote lines
      if (name === "Blockquote") {
        const startLine = doc.lineAt(from).number;
        const endLine = doc.lineAt(to).number;
        for (let ln = startLine; ln <= endLine; ln++) {
          const line = doc.line(ln);
          decorations.push(
            Decoration.line({ class: "cm-live-blockquote" }).range(line.from),
          );
          if (!cursorOnLine(state, line.from)) {
            const match = line.text.match(/^(\s*>\s?)/);
            if (match && match[1]) {
              decorations.push(
                Decoration.replace({}).range(
                  line.from,
                  line.from + match[1].length,
                ),
              );
            }
          }
        }
      }

      // Task checkboxes (- [ ] / - [x])
      if (name === "TaskMarker") {
        const markerText = doc.sliceString(from, to);
        const checked = markerText.toLowerCase() === "[x]";
        if (checked) {
          const line = doc.lineAt(from);
          decorations.push(
            Decoration.line({ class: "cm-live-task-done" }).range(line.from),
          );
        }
        if (!selectionIntersects(state, from, to)) {
          decorations.push(
            Decoration.replace({
              widget: new CheckboxWidget(checked, from, to),
            }).range(from, to),
          );
        }
      }

      // Inline formatting (hide delimiters when cursor is not touching the token)
      if (name === "StrongEmphasis" && !selectionIntersects(state, from, to)) {
        const marks = node.node.getChildren("EmphasisMark");
        if (marks.length >= 2) {
          const open = marks[0]!;
          const close = marks[marks.length - 1]!;
          decorations.push(Decoration.replace({}).range(open.from, open.to));
          decorations.push(
            Decoration.mark({ class: "cm-live-strong" }).range(open.to, close.from),
          );
          decorations.push(Decoration.replace({}).range(close.from, close.to));
        }
      }

      if (name === "Emphasis" && !selectionIntersects(state, from, to)) {
        const marks = node.node.getChildren("EmphasisMark");
        if (marks.length >= 2) {
          const open = marks[0]!;
          const close = marks[marks.length - 1]!;
          decorations.push(Decoration.replace({}).range(open.from, open.to));
          decorations.push(
            Decoration.mark({ class: "cm-live-em" }).range(open.to, close.from),
          );
          decorations.push(Decoration.replace({}).range(close.from, close.to));
        }
      }

      if (name === "Strikethrough" && !selectionIntersects(state, from, to)) {
        const marks = node.node.getChildren("StrikethroughMark");
        if (marks.length >= 2) {
          const open = marks[0]!;
          const close = marks[marks.length - 1]!;
          decorations.push(Decoration.replace({}).range(open.from, open.to));
          decorations.push(
            Decoration.mark({ class: "cm-live-strike" }).range(open.to, close.from),
          );
          decorations.push(Decoration.replace({}).range(close.from, close.to));
        }
      }

      if (name === "InlineCode" && !selectionIntersects(state, from, to)) {
        const marks = node.node.getChildren("CodeMark");
        if (marks.length >= 2) {
          const open = marks[0]!;
          const close = marks[marks.length - 1]!;
          decorations.push(Decoration.replace({}).range(open.from, open.to));
          decorations.push(
            Decoration.mark({ class: "cm-live-inline-code" }).range(
              open.to,
              close.from,
            ),
          );
          decorations.push(Decoration.replace({}).range(close.from, close.to));
        }
      }

      // Inline or standalone Markdown images ![alt](url)
      if (name === "Image" && !selectionIntersects(state, from, to)) {
        const raw = doc.sliceString(from, to);
        const match = raw.match(/^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)$/);
        if (match) {
          const alt = match[1] ?? "";
          const src = match[2] ?? "";
          if (isAllowedImageSrc(src)) {
            const line = doc.lineAt(from);
            const standaloneLine =
              line.text.trim() === raw.trim() && from >= line.from && to <= line.to;
            hiddenBlocks.push({ from, to });
            if (standaloneLine) {
              decorations.push(
                Decoration.replace({
                  block: true,
                  widget: new ImageWidget(alt, src, from, to, true),
                }).range(line.from, line.to),
              );
            } else {
              decorations.push(
                Decoration.replace({
                  widget: new ImageWidget(alt, src, from, to, false),
                }).range(from, to),
              );
            }
            return false;
          }
        }
      }

      if (name === "Link" && !selectionIntersects(state, from, to)) {
        const urlNode = node.node.getChild("URL");
        const marks = node.node.getChildren("LinkMark");
        if (urlNode && marks.length >= 2) {
          const openBracket = marks[0]!;
          const closeBracket = marks[1]!;
          const href = doc.sliceString(urlNode.from, urlNode.to).trim();
          if (openBracket.to < closeBracket.from && /^https?:\/\//i.test(href)) {
            decorations.push(
              Decoration.replace({}).range(openBracket.from, openBracket.to),
            );
            decorations.push(
              Decoration.mark({
                class: "cm-live-link",
                attributes: { "data-href": href, title: `${href} (Ctrl/Cmd+Click to open)` },
              }).range(openBracket.to, closeBracket.from),
            );
            decorations.push(
              Decoration.replace({}).range(closeBracket.from, to),
            );
          }
        }
      }
    },
  });

  return Decoration.set(decorations, true);
}

const liveMarkdownField = StateField.define<DecorationSet>({
  create(state) {
    return buildLiveDecorations(state);
  },
  update(prev, tr) {
    const prevConfig = tr.startState.facet(liveMarkdownConfigFacet);
    const nextConfig = tr.state.facet(liveMarkdownConfigFacet);
    if (
      tr.docChanged ||
      tr.selection ||
      prevConfig.enabled !== nextConfig.enabled ||
      prevConfig.codeLineNumbers !== nextConfig.codeLineNumbers ||
      prevConfig.noteTitle !== nextConfig.noteTitle
    ) {
      return buildLiveDecorations(tr.state);
    }
    return prev;
  },
  provide(field) {
    return EditorView.decorations.from(field);
  },
});

const liveLinkClickHandler = EditorView.domEventHandlers({
  mousedown(event) {
    if (!(event.ctrlKey || event.metaKey)) return false;
    const target = event.target as HTMLElement | null;
    const linkEl = target?.closest<HTMLElement>(".cm-live-link[data-href]");
    const href = linkEl?.dataset.href;
    if (href && /^https?:\/\//i.test(href)) {
      event.preventDefault();
      window.open(href, "_blank", "noopener,noreferrer");
      return true;
    }
    return false;
  },
});

export function liveMarkdownExtension(): Extension {
  return [liveMarkdownField, liveLinkClickHandler];
}
