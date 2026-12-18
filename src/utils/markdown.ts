import DOMPurify from "dompurify";
import hljs from "highlight.js/lib/core";
import bash from "highlight.js/lib/languages/bash";
import c from "highlight.js/lib/languages/c";
import cpp from "highlight.js/lib/languages/cpp";
import css from "highlight.js/lib/languages/css";
import diff from "highlight.js/lib/languages/diff";
import dockerfile from "highlight.js/lib/languages/dockerfile";
import go from "highlight.js/lib/languages/go";
import graphql from "highlight.js/lib/languages/graphql";
import http from "highlight.js/lib/languages/http";
import ini from "highlight.js/lib/languages/ini";
import java from "highlight.js/lib/languages/java";
import javascript from "highlight.js/lib/languages/javascript";
import json from "highlight.js/lib/languages/json";
import lua from "highlight.js/lib/languages/lua";
import markdownLang from "highlight.js/lib/languages/markdown";
import php from "highlight.js/lib/languages/php";
import plaintext from "highlight.js/lib/languages/plaintext";
import python from "highlight.js/lib/languages/python";
import ruby from "highlight.js/lib/languages/ruby";
import rust from "highlight.js/lib/languages/rust";
import scss from "highlight.js/lib/languages/scss";
import shell from "highlight.js/lib/languages/shell";
import sql from "highlight.js/lib/languages/sql";
import typescript from "highlight.js/lib/languages/typescript";
import xml from "highlight.js/lib/languages/xml";
import yaml from "highlight.js/lib/languages/yaml";
import { marked } from "marked";

hljs.registerLanguage("bash", bash);
hljs.registerLanguage("sh", bash);
hljs.registerLanguage("zsh", bash);
hljs.registerLanguage("shell", shell);
hljs.registerLanguage("c", c);
hljs.registerLanguage("cpp", cpp);
hljs.registerLanguage("c++", cpp);
hljs.registerLanguage("css", css);
hljs.registerLanguage("scss", scss);
hljs.registerLanguage("diff", diff);
hljs.registerLanguage("dockerfile", dockerfile);
hljs.registerLanguage("docker", dockerfile);
hljs.registerLanguage("go", go);
hljs.registerLanguage("golang", go);
hljs.registerLanguage("graphql", graphql);
hljs.registerLanguage("gql", graphql);
hljs.registerLanguage("http", http);
hljs.registerLanguage("ini", ini);
hljs.registerLanguage("toml", ini);
hljs.registerLanguage("java", java);
hljs.registerLanguage("javascript", javascript);
hljs.registerLanguage("js", javascript);
hljs.registerLanguage("jsx", javascript);
hljs.registerLanguage("json", json);
hljs.registerLanguage("lua", lua);
hljs.registerLanguage("markdown", markdownLang);
hljs.registerLanguage("md", markdownLang);
hljs.registerLanguage("php", php);
hljs.registerLanguage("plaintext", plaintext);
hljs.registerLanguage("text", plaintext);
hljs.registerLanguage("txt", plaintext);
hljs.registerLanguage("python", python);
hljs.registerLanguage("py", python);
hljs.registerLanguage("ruby", ruby);
hljs.registerLanguage("rb", ruby);
hljs.registerLanguage("rust", rust);
hljs.registerLanguage("rs", rust);
hljs.registerLanguage("sql", sql);
hljs.registerLanguage("typescript", typescript);
hljs.registerLanguage("ts", typescript);
hljs.registerLanguage("tsx", typescript);
hljs.registerLanguage("xml", xml);
hljs.registerLanguage("html", xml);
hljs.registerLanguage("svg", xml);
hljs.registerLanguage("yaml", yaml);
hljs.registerLanguage("yml", yaml);

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function highlightCode(
  code: string,
  rawLang?: string,
): { html: string; language: string } {
  const normalized = (rawLang ?? "").trim().split(/\s+/)[0]?.toLowerCase() ?? "";

  if (normalized && hljs.getLanguage(normalized)) {
    const result = hljs.highlight(code, {
      language: normalized,
      ignoreIllegals: true,
    });
    return { html: result.value, language: normalized };
  }

  if (!normalized && code.trim().length > 0 && code.length < 20_000) {
    const auto = hljs.highlightAuto(code);
    if (auto.relevance >= 5 && auto.language) {
      return { html: auto.value, language: auto.language };
    }
  }

  return {
    html: escapeHtml(code),
    language: normalized || "text",
  };
}

export function renderInlineMarkdown(text: string): string {
  const rawHtml = marked.parseInline(text, { gfm: true, breaks: false }) as string;
  return sanitizeHtml(rawHtml);
}

export function sanitizeHtml(html: string): string {
  const clean = DOMPurify.sanitize(html, {
    USE_PROFILES: { html: true },
    ADD_ATTR: ["target", "rel"],
  });
  return clean.replace(/<a\s+(?![^>]*target=)/gi, '<a target="_blank" rel="noopener noreferrer" ');
}

function escapeMdCell(cell: string): string {
  return cell.replace(/\r?\n/g, " ").replace(/\|/g, "\\|").trim();
}

export function tableToMarkdown(
  headers: string[],
  alignments: Array<"left" | "center" | "right" | null>,
  rows: string[][],
): string {
  const cleanHeaders = headers.map(escapeMdCell);
  const cleanRows = rows.map(row =>
    headers.map((_, colIdx) => escapeMdCell(row[colIdx] ?? "")),
  );

  const widths = cleanHeaders.map((h, i) => {
    const maxRow = cleanRows.reduce((m, r) => Math.max(m, (r[i] ?? "").length), 0);
    return Math.max(3, h.length, maxRow);
  });

  const formatRow = (cells: string[]) =>
    `| ${cells.map((c, i) => c.padEnd(widths[i] ?? 3)).join(" | ")} |`;

  const separator = `| ${widths
    .map((w, i) => {
      const align = alignments[i];
      if (align === "center") return `:${"-".repeat(Math.max(1, w - 2))}:`;
      if (align === "right") return `${"-".repeat(Math.max(2, w - 1))}:`;
      if (align === "left") return `:${"-".repeat(Math.max(2, w - 1))}`;
      return "-".repeat(w);
    })
    .join(" | ")} |`;

  return [formatRow(cleanHeaders), separator, ...cleanRows.map(formatRow)].join("\n");
}

function escapeCsvCell(value: string): string {
  const normalized = value.replace(/\r?\n/g, " ");
  if (/[",\r\n]/.test(normalized)) {
    return `"${normalized.replace(/"/g, '""')}"`;
  }
  return normalized;
}

export function tableToCsv(headers: string[], rows: string[][]): string {
  const lines = [
    headers.map(escapeCsvCell).join(","),
    ...rows.map(row =>
      headers.map((_, colIdx) => escapeCsvCell(row[colIdx] ?? "")).join(","),
    ),
  ];
  return lines.join("\r\n");
}

export function toggleTaskInMarkdown(content: string, targetIndex: number): string {
  const lines = content.split("\n");
  let inCodeFence = false;
  let fenceChar = "";
  let seen = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const fenceMatch = line.match(/^\s*(`{3,}|~{3,})/);
    if (fenceMatch) {
      const marker = fenceMatch[1]![0]!;
      if (!inCodeFence) {
        inCodeFence = true;
        fenceChar = marker;
      } else if (marker === fenceChar) {
        inCodeFence = false;
      }
      continue;
    }
    if (inCodeFence) continue;

    const taskMatch = line.match(/^(\s*(?:[-*+]|\d+\.)\s+\[)([ xX])(\].*)$/);
    if (taskMatch) {
      if (seen === targetIndex) {
        const nextCheck = taskMatch[2] === " " ? "x" : " ";
        lines[i] = `${taskMatch[1]}${nextCheck}${taskMatch[3]}`;
        return lines.join("\n");
      }
      seen += 1;
    }
  }
  return content;
}
