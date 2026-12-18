import { useMemo, useRef, useState } from "react";
import type { Tokens } from "marked";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Download,
  FileSpreadsheet,
  RotateCcw,
} from "lucide-react";
import {
  renderInlineMarkdown,
  tableToCsv,
  tableToMarkdown,
} from "../utils/markdown";

type SortDirection = "asc" | "desc";

type InteractiveTableProps = {
  token: Tokens.Table;
  tableIndex: number;
  noteTitle: string;
};

const MIN_COL_WIDTH = 72;

function stripForSort(text: string): string {
  return text.replace(/[`*_~[\]()]/g, "").trim();
}

export function InteractiveTable({
  token,
  tableIndex,
  noteTitle,
}: InteractiveTableProps) {
  const headers = useMemo(() => token.header.map(cell => cell.text), [token.header]);
  const alignments = token.align;
  const rawRows = useMemo(
    () => token.rows.map(row => row.map(cell => cell.text)),
    [token.rows],
  );

  const [colWidths, setColWidths] = useState<Record<number, number>>({});
  const [resizingCol, setResizingCol] = useState<number | null>(null);
  const [sort, setSort] = useState<{ col: number; dir: SortDirection } | null>(null);
  const [copiedMode, setCopiedMode] = useState<"md" | "csv" | null>(null);

  const headerRefs = useRef<Array<HTMLTableCellElement | null>>([]);

  const hasCustomWidths = Object.keys(colWidths).length > 0;

  const sortedRows = useMemo(() => {
    if (!sort) return rawRows;
    const { col, dir } = sort;
    const factor = dir === "asc" ? 1 : -1;
    return [...rawRows].sort((a, b) => {
      const av = stripForSort(a[col] ?? "");
      const bv = stripForSort(b[col] ?? "");
      const an = Number(av.replace(/,/g, ""));
      const bn = Number(bv.replace(/,/g, ""));
      if (av !== "" && bv !== "" && !Number.isNaN(an) && !Number.isNaN(bn)) {
        return (an - bn) * factor;
      }
      return av.localeCompare(bv, undefined, { numeric: true, sensitivity: "base" }) * factor;
    });
  }, [rawRows, sort]);

  const handleToggleSort = (colIdx: number) => {
    setSort(prev => {
      if (!prev || prev.col !== colIdx) return { col: colIdx, dir: "asc" };
      if (prev.dir === "asc") return { col: colIdx, dir: "desc" };
      return null;
    });
  };

  const handleStartResize = (colIdx: number, e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();

    const targetEl = e.currentTarget;
    targetEl.setPointerCapture(e.pointerId);

    // Snapshot all current rendered header widths on first resize so other columns don't jump
    const initialWidths: Record<number, number> = { ...colWidths };
    headers.forEach((_, idx) => {
      if (initialWidths[idx] == null) {
        const th = headerRefs.current[idx];
        initialWidths[idx] = Math.max(
          MIN_COL_WIDTH,
          Math.round(th?.getBoundingClientRect().width ?? 140),
        );
      }
    });

    const startX = e.clientX;
    const startWidth = initialWidths[colIdx] ?? 140;
    setColWidths(initialWidths);
    setResizingCol(colIdx);

    const onMove = (moveEvent: PointerEvent) => {
      const delta = moveEvent.clientX - startX;
      const nextWidth = Math.max(MIN_COL_WIDTH, Math.round(startWidth + delta));
      setColWidths(prev => ({ ...prev, [colIdx]: nextWidth }));
    };

    const onUp = () => {
      setResizingCol(null);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };

  const handleCopyMarkdown = async () => {
    try {
      const md = tableToMarkdown(headers, alignments, sortedRows);
      await navigator.clipboard.writeText(md);
      setCopiedMode("md");
      setTimeout(() => setCopiedMode(null), 1600);
    } catch {
      /* clipboard permission denied */
    }
  };

  const handleCopyCsv = async () => {
    try {
      const csv = tableToCsv(headers, sortedRows);
      await navigator.clipboard.writeText(csv);
      setCopiedMode("csv");
      setTimeout(() => setCopiedMode(null), 1600);
    } catch {
      /* clipboard permission denied */
    }
  };

  const handleExportCsv = () => {
    const csv = tableToCsv(headers, sortedRows);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const slug =
      noteTitle
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") || "table";
    const a = document.createElement("a");
    a.href = url;
    a.download = `${slug}-table-${tableIndex + 1}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="md-table-card">
      <div className="md-table-toolbar">
        <span className="md-table-meta">
          {sortedRows.length} {sortedRows.length === 1 ? "row" : "rows"} × {headers.length}{" "}
          {headers.length === 1 ? "col" : "cols"}
        </span>
        <div className="md-table-actions">
          {hasCustomWidths && (
            <button
              type="button"
              className="md-action-btn"
              onClick={() => setColWidths({})}
              title="Reset column widths"
            >
              <RotateCcw className="md-action-icon" strokeWidth={1.75} />
              <span>Reset</span>
            </button>
          )}
          <button
            type="button"
            className="md-action-btn"
            onClick={() => void handleCopyMarkdown()}
            title="Copy table as Markdown"
          >
            {copiedMode === "md" ? (
              <>
                <Check className="md-action-icon md-action-icon-ok" strokeWidth={2} />
                <span>Copied MD</span>
              </>
            ) : (
              <>
                <Copy className="md-action-icon" strokeWidth={1.75} />
                <span>Copy MD</span>
              </>
            )}
          </button>
          <button
            type="button"
            className="md-action-btn"
            onClick={() => void handleCopyCsv()}
            title="Copy table as CSV"
          >
            {copiedMode === "csv" ? (
              <>
                <Check className="md-action-icon md-action-icon-ok" strokeWidth={2} />
                <span>Copied CSV</span>
              </>
            ) : (
              <>
                <FileSpreadsheet className="md-action-icon" strokeWidth={1.75} />
                <span>Copy CSV</span>
              </>
            )}
          </button>
          <button
            type="button"
            className="md-action-btn"
            onClick={handleExportCsv}
            title="Download CSV file"
          >
            <Download className="md-action-icon" strokeWidth={1.75} />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      <div className="md-table-scroll">
        <table
          className={`md-table ${hasCustomWidths ? "md-table-fixed" : ""}`}
          style={
            hasCustomWidths
              ? {
                  width: headers.reduce(
                    (sum, _, idx) => sum + (colWidths[idx] ?? 140),
                    0,
                  ),
                }
              : undefined
          }
        >
          {hasCustomWidths && (
            <colgroup>
              {headers.map((_, idx) => (
                <col
                  key={idx}
                  style={{ width: `${colWidths[idx] ?? 140}px` }}
                />
              ))}
            </colgroup>
          )}
          <thead>
            <tr>
              {headers.map((headerText, colIdx) => {
                const align = alignments[colIdx] ?? undefined;
                const isSorted = sort?.col === colIdx;
                return (
                  <th
                    key={colIdx}
                    ref={el => {
                      headerRefs.current[colIdx] = el;
                    }}
                    style={{ textAlign: align }}
                    className="md-table-th"
                  >
                    <button
                      type="button"
                      className="md-table-sort-btn"
                      onClick={() => handleToggleSort(colIdx)}
                      title="Click to sort column"
                    >
                      <span
                        className="md-table-cell-content"
                        dangerouslySetInnerHTML={{
                          __html: renderInlineMarkdown(headerText),
                        }}
                      />
                      {isSorted &&
                        (sort.dir === "asc" ? (
                          <ArrowUp className="md-sort-icon" strokeWidth={2} />
                        ) : (
                          <ArrowDown className="md-sort-icon" strokeWidth={2} />
                        ))}
                    </button>
                    <div
                      role="separator"
                      aria-orientation="vertical"
                      aria-label={`Resize column ${colIdx + 1}`}
                      className={`md-col-resizer ${resizingCol === colIdx ? "md-col-resizer-active" : ""}`}
                      onPointerDown={e => handleStartResize(colIdx, e)}
                      onDoubleClick={e => {
                        e.stopPropagation();
                        setColWidths(prev => {
                          const next = { ...prev };
                          delete next[colIdx];
                          return next;
                        });
                      }}
                    />
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {sortedRows.map((row, rowIdx) => (
              <tr key={rowIdx}>
                {headers.map((_, colIdx) => (
                  <td
                    key={colIdx}
                    style={{ textAlign: alignments[colIdx] ?? undefined }}
                    className="md-table-td"
                  >
                    <div
                      className="md-table-cell-content"
                      dangerouslySetInnerHTML={{
                        __html: renderInlineMarkdown(row[colIdx] ?? ""),
                      }}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
