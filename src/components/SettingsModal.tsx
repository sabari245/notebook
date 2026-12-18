import { useEffect, useState } from "react";
import {
  Keyboard,
  LogOut,
  Minus,
  Plus,
  RotateCcw,
  Sliders,
  User,
  X,
} from "lucide-react";
import type { SessionMeta } from "../types/note";
import { fetchSessionMeta, logoutSession } from "../utils/api";
import {
  MAX_FONT_SIZE,
  MIN_FONT_SIZE,
  SHORTCUT_LABELS,
  eventToShortcut,
  type AppSettings,
  type ShortcutAction,
} from "../utils/settings";

type SettingsTab = "editor" | "shortcuts" | "account";

type SettingsModalProps = {
  open: boolean;
  onClose: () => void;
  settings: AppSettings;
  onUpdateSetting: <K extends keyof Omit<AppSettings, "shortcuts">>(
    key: K,
    value: AppSettings[K],
  ) => void;
  onUpdateShortcut: (action: ShortcutAction, binding: string) => void;
  onResetShortcuts: () => void;
  onResetAll: () => void;
};

const SHORTCUT_ORDER: ShortcutAction[] = [
  "toggleSidebar",
  "newNote",
  "searchNotes",
  "openHistory",
  "toggleLiveMarkdown",
  "toggleLineNumbers",
  "insertTable",
  "insertCodeBlock",
  "insertImage",
  "zoomIn",
  "zoomOut",
  "openSettings",
];

function ToggleRow({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="settings-row">
      <div className="settings-row-info">
        <span className="settings-row-label">{label}</span>
        <span className="settings-row-desc">{description}</span>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        className={`settings-switch ${checked ? "settings-switch-on" : ""}`}
        onClick={() => onChange(!checked)}
      >
        <span className="settings-switch-thumb" />
      </button>
    </div>
  );
}

export function SettingsModal({
  open,
  onClose,
  settings,
  onUpdateSetting,
  onUpdateShortcut,
  onResetShortcuts,
  onResetAll,
}: SettingsModalProps) {
  const [tab, setTab] = useState<SettingsTab>("editor");
  const [recordingAction, setRecordingAction] = useState<ShortcutAction | null>(
    null,
  );
  const [session, setSession] = useState<SessionMeta | null>(null);

  useEffect(() => {
    if (!open) {
      setRecordingAction(null);
      return;
    }
    void fetchSessionMeta().then(setSession);
  }, [open]);

  useEffect(() => {
    if (!open) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (recordingAction) {
        e.preventDefault();
        e.stopPropagation();
        if (e.key === "Escape") {
          setRecordingAction(null);
          return;
        }
        const combo = eventToShortcut(e);
        if (combo) {
          onUpdateShortcut(recordingAction, combo);
          setRecordingAction(null);
        }
        return;
      }

      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };

    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [open, recordingAction, onUpdateShortcut, onClose]);

  if (!open) return null;

  return (
    <div
      className="modal-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Settings"
    >
      <div className="modal-card settings-modal" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">Settings</h2>
          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            aria-label="Close settings"
          >
            <X className="modal-icon" strokeWidth={1.75} />
          </button>
        </div>

        <div className="settings-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "editor"}
            className={`settings-tab ${tab === "editor" ? "settings-tab-active" : ""}`}
            onClick={() => setTab("editor")}
          >
            <Sliders className="settings-tab-icon" strokeWidth={1.75} />
            Editor
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "shortcuts"}
            className={`settings-tab ${tab === "shortcuts" ? "settings-tab-active" : ""}`}
            onClick={() => setTab("shortcuts")}
          >
            <Keyboard className="settings-tab-icon" strokeWidth={1.75} />
            Shortcuts
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "account"}
            className={`settings-tab ${tab === "account" ? "settings-tab-active" : ""}`}
            onClick={() => setTab("account")}
          >
            <User className="settings-tab-icon" strokeWidth={1.75} />
            Account
          </button>
        </div>

        <div className="modal-body">
          {tab === "editor" && (
            <div className="settings-section">
              <ToggleRow
                label="Live Markdown"
                description="Render headings, checklists, tables, and highlighted code blocks inline as you write"
                checked={settings.liveMarkdown}
                onChange={v => onUpdateSetting("liveMarkdown", v)}
              />
              <ToggleRow
                label="Ruled paper lines"
                description="Show classic notebook rules under text lines (tables and code stay clean)"
                checked={settings.showRuledLines}
                onChange={v => onUpdateSetting("showRuledLines", v)}
              />
              <ToggleRow
                label="Line numbers"
                description="Show line numbers in the left gutter"
                checked={settings.showLineNumbers}
                onChange={v => onUpdateSetting("showLineNumbers", v)}
              />
              <ToggleRow
                label="Code block line numbers"
                description="Show line numbers inside rendered fenced code blocks"
                checked={settings.codeLineNumbers}
                onChange={v => onUpdateSetting("codeLineNumbers", v)}
              />
              <ToggleRow
                label="Word wrap"
                description="Wrap long lines to fit the editor width"
                checked={settings.wordWrap}
                onChange={v => onUpdateSetting("wordWrap", v)}
              />
              <ToggleRow
                label="Spell check"
                description="Highlight spelling mistakes in the editor"
                checked={settings.spellCheck}
                onChange={v => onUpdateSetting("spellCheck", v)}
              />

              <div className="settings-row">
                <div className="settings-row-info">
                  <span className="settings-row-label">Font size</span>
                  <span className="settings-row-desc">
                    Editor text size ({MIN_FONT_SIZE}px – {MAX_FONT_SIZE}px)
                  </span>
                </div>
                <div className="settings-stepper">
                  <button
                    type="button"
                    className="settings-stepper-btn"
                    onClick={() =>
                      onUpdateSetting(
                        "fontSize",
                        Math.max(MIN_FONT_SIZE, settings.fontSize - 1),
                      )
                    }
                    disabled={settings.fontSize <= MIN_FONT_SIZE}
                    aria-label="Decrease font size"
                  >
                    <Minus className="settings-stepper-icon" strokeWidth={1.75} />
                  </button>
                  <span className="settings-stepper-val">{settings.fontSize}px</span>
                  <button
                    type="button"
                    className="settings-stepper-btn"
                    onClick={() =>
                      onUpdateSetting(
                        "fontSize",
                        Math.min(MAX_FONT_SIZE, settings.fontSize + 1),
                      )
                    }
                    disabled={settings.fontSize >= MAX_FONT_SIZE}
                    aria-label="Increase font size"
                  >
                    <Plus className="settings-stepper-icon" strokeWidth={1.75} />
                  </button>
                </div>
              </div>

              <div className="settings-row">
                <div className="settings-row-info">
                  <span className="settings-row-label">Tab size</span>
                  <span className="settings-row-desc">Spaces per indentation level</span>
                </div>
                <div className="settings-pill-group">
                  {([2, 4] as const).map(size => (
                    <button
                      key={size}
                      type="button"
                      className={`settings-pill ${settings.tabSize === size ? "settings-pill-active" : ""}`}
                      onClick={() => onUpdateSetting("tabSize", size)}
                    >
                      {size} spaces
                    </button>
                  ))}
                </div>
              </div>

              <div className="settings-footer-actions">
                <button
                  type="button"
                  className="settings-secondary-btn"
                  onClick={onResetAll}
                >
                  <RotateCcw className="settings-btn-icon" strokeWidth={1.75} />
                  Reset all settings
                </button>
              </div>
            </div>
          )}

          {tab === "shortcuts" && (
            <div className="settings-section">
              <p className="settings-hint">
                Click any shortcut to rebind it. Press a modifier key (Alt, Ctrl,
                or Shift) plus a key, or Escape to cancel.
              </p>

              <div className="shortcut-list">
                {SHORTCUT_ORDER.map(action => {
                  const meta = SHORTCUT_LABELS[action];
                  const isRecording = recordingAction === action;
                  return (
                    <div key={action} className="settings-row shortcut-row">
                      <div className="settings-row-info">
                        <span className="settings-row-label">{meta.label}</span>
                        <span className="settings-row-desc">{meta.description}</span>
                      </div>
                      <button
                        type="button"
                        className={`shortcut-key-btn ${isRecording ? "shortcut-key-btn-recording" : ""}`}
                        onClick={() =>
                          setRecordingAction(isRecording ? null : action)
                        }
                      >
                        {isRecording ? "Press keys…" : settings.shortcuts[action]}
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="shortcut-builtin-note">
                <span>Built-in editor keys:</span>
                <span>
                  <kbd>Ctrl/Cmd+Z</kbd> Undo · <kbd>Ctrl/Cmd+Shift+Z</kbd> Redo ·{" "}
                  <kbd>Ctrl/Cmd+F</kbd> Find
                </span>
              </div>

              <div className="settings-footer-actions">
                <button
                  type="button"
                  className="settings-secondary-btn"
                  onClick={onResetShortcuts}
                >
                  <RotateCcw className="settings-btn-icon" strokeWidth={1.75} />
                  Reset default shortcuts
                </button>
              </div>
            </div>
          )}

          {tab === "account" && (
            <div className="settings-section">
              <div className="account-card">
                <div className="account-row">
                  <span className="account-label">Signed in as</span>
                  <span className="account-value">
                    {session?.email ?? "Loading…"}
                  </span>
                </div>
                <div className="account-row">
                  <span className="account-label">Session persistence</span>
                  <span className="account-value">
                    {session?.ttlDays ?? 90}-day sliding inactivity window
                  </span>
                </div>
                {session?.expiresAt && (
                  <div className="account-row">
                    <span className="account-label">Current expiry</span>
                    <span className="account-value">
                      {new Date(session.expiresAt).toLocaleDateString(undefined, {
                        year: "numeric",
                        month: "short",
                        day: "numeric",
                      })}
                    </span>
                  </div>
                )}
              </div>

              <div className="settings-footer-actions">
                <button
                  type="button"
                  className="settings-danger-btn"
                  onClick={() => void logoutSession()}
                >
                  <LogOut className="settings-btn-icon" strokeWidth={1.75} />
                  Sign out
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
