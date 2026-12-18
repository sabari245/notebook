import { useMemo, useState } from "react";
import { Check, Copy, Hash } from "lucide-react";
import { highlightCode } from "../utils/markdown";

type CodeBlockProps = {
  code: string;
  lang?: string;
  defaultShowLineNumbers?: boolean;
};

export function CodeBlock({
  code,
  lang,
  defaultShowLineNumbers = true,
}: CodeBlockProps) {
  const [copied, setCopied] = useState(false);
  const [showNumbers, setShowNumbers] = useState(defaultShowLineNumbers);

  const { html, language } = useMemo(() => highlightCode(code, lang), [code, lang]);
  const lines = useMemo(() => {
    const split = code.split("\n");
    return split.length > 0 ? split : [""];
  }, [code]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard permission denied */
    }
  };

  return (
    <div className="md-code-block">
      <div className="md-code-header">
        <span className="md-code-lang">{language}</span>
        <div className="md-code-actions">
          <button
            type="button"
            className={`md-action-btn ${showNumbers ? "md-action-btn-active" : ""}`}
            onClick={() => setShowNumbers(v => !v)}
            title="Toggle code line numbers"
          >
            <Hash className="md-action-icon" strokeWidth={1.75} />
            <span>Lines</span>
          </button>
          <button
            type="button"
            className="md-action-btn"
            onClick={() => void handleCopy()}
            title="Copy code"
          >
            {copied ? (
              <>
                <Check className="md-action-icon md-action-icon-ok" strokeWidth={2} />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="md-action-icon" strokeWidth={1.75} />
                <span>Copy</span>
              </>
            )}
          </button>
        </div>
      </div>

      <div className="md-code-scroll">
        {showNumbers && (
          <div className="md-code-gutter" aria-hidden="true">
            {lines.map((_, idx) => (
              <span key={idx} className="md-code-line-num">
                {idx + 1}
              </span>
            ))}
          </div>
        )}
        <pre className="md-code-pre">
          <code
            className={`hljs language-${language}`}
            dangerouslySetInnerHTML={{ __html: html }}
          />
        </pre>
      </div>
    </div>
  );
}
