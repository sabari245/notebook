export type ShortcutAction =
  | "toggleSidebar"
  | "newNote"
  | "searchNotes"
  | "toggleLiveMarkdown"
  | "toggleLineNumbers"
  | "openSettings"
  | "openHistory"
  | "insertTable"
  | "insertCodeBlock"
  | "insertImage"
  | "zoomIn"
  | "zoomOut";

export type ShortcutMap = Record<ShortcutAction, string>;

export interface AppSettings {
  liveMarkdown: boolean;
  showLineNumbers: boolean;
  showRuledLines: boolean;
  codeLineNumbers: boolean;
  fontSize: number;
  spellCheck: boolean;
  wordWrap: boolean;
  tabSize: 2 | 4;
  shortcuts: ShortcutMap;
}

export const SHORTCUT_LABELS: Record<
  ShortcutAction,
  { label: string; description: string }
> = {
  toggleSidebar: {
    label: "Toggle sidebar",
    description: "Show or hide the notes list",
  },
  newNote: {
    label: "New note",
    description: "Create a blank note",
  },
  searchNotes: {
    label: "Search notes",
    description: "Open sidebar and focus search",
  },
  toggleLiveMarkdown: {
    label: "Toggle live Markdown",
    description: "Switch between live rendered view and raw syntax",
  },
  toggleLineNumbers: {
    label: "Toggle line numbers",
    description: "Show or hide editor line numbers",
  },
  insertTable: {
    label: "Insert table",
    description: "Insert a starter Markdown table at cursor",
  },
  insertCodeBlock: {
    label: "Insert code block",
    description: "Insert a fenced code block at cursor",
  },
  insertImage: {
    label: "Insert image",
    description: "Upload and insert an image from your computer",
  },
  zoomIn: {
    label: "Zoom in",
    description: "Increase editor font size",
  },
  zoomOut: {
    label: "Zoom out",
    description: "Decrease editor font size",
  },
  openSettings: {
    label: "Open settings",
    description: "Open or close the settings dialog",
  },
  openHistory: {
    label: "Version history",
    description: "Browse and restore previous versions of this note",
  },
};

export const DEFAULT_SHORTCUTS: ShortcutMap = {
  toggleSidebar: "Alt+B",
  newNote: "Alt+N",
  searchNotes: "Alt+K",
  toggleLiveMarkdown: "Alt+M",
  toggleLineNumbers: "Alt+L",
  insertTable: "Alt+T",
  insertCodeBlock: "Alt+C",
  insertImage: "Alt+I",
  zoomIn: "Alt+=",
  zoomOut: "Alt+-",
  openSettings: "Alt+,",
  openHistory: "Alt+H",
};

export const DEFAULT_SETTINGS: AppSettings = {
  liveMarkdown: true,
  showLineNumbers: true,
  showRuledLines: true,
  codeLineNumbers: true,
  fontSize: 15,
  spellCheck: true,
  wordWrap: true,
  tabSize: 2,
  shortcuts: { ...DEFAULT_SHORTCUTS },
};

export const MIN_FONT_SIZE = 12;
export const MAX_FONT_SIZE = 24;

const SETTINGS_STORAGE_KEY = "notepad-settings-v1";

const CODE_KEY_MAP: Record<string, string> = {
  Comma: ",",
  Period: ".",
  Slash: "/",
  Minus: "-",
  Equal: "=",
  BracketLeft: "[",
  BracketRight: "]",
  Backslash: "\\",
  Semicolon: ";",
  Quote: "'",
  Backquote: "`",
  Space: "Space",
};

const MODIFIER_KEYS = new Set(["Control", "Alt", "Shift", "Meta"]);

function normalizeKeyFromEvent(e: KeyboardEvent): string | null {
  if (MODIFIER_KEYS.has(e.key)) return null;

  if (e.code.startsWith("Key") && e.code.length === 4) {
    return e.code.slice(3).toUpperCase();
  }
  if (e.code.startsWith("Digit") && e.code.length === 6) {
    return e.code.slice(5);
  }
  if (CODE_KEY_MAP[e.code]) {
    return CODE_KEY_MAP[e.code]!;
  }
  if (e.key.length === 1) {
    return e.key.toUpperCase();
  }
  return e.key;
}

export function eventToShortcut(e: KeyboardEvent): string | null {
  const key = normalizeKeyFromEvent(e);
  if (!key) return null;

  const mods: string[] = [];
  if (e.ctrlKey) mods.push("Ctrl");
  if (e.metaKey) mods.push("Meta");
  if (e.altKey) mods.push("Alt");
  if (e.shiftKey) mods.push("Shift");

  // Require at least one modifier so normal typing is never captured
  if (mods.length === 0) return null;
  return [...mods, key].join("+");
}

export function matchesShortcut(e: KeyboardEvent, binding: string): boolean {
  if (!binding) return false;
  const pressed = eventToShortcut(e);
  if (!pressed) return false;
  return pressed.toLowerCase() === binding.trim().toLowerCase();
}

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS, shortcuts: { ...DEFAULT_SHORTCUTS } };
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    const fontSize =
      typeof parsed.fontSize === "number" && Number.isFinite(parsed.fontSize)
        ? Math.min(MAX_FONT_SIZE, Math.max(MIN_FONT_SIZE, Math.round(parsed.fontSize)))
        : DEFAULT_SETTINGS.fontSize;

    return {
      liveMarkdown:
        typeof parsed.liveMarkdown === "boolean"
          ? parsed.liveMarkdown
          : DEFAULT_SETTINGS.liveMarkdown,
      showLineNumbers:
        typeof parsed.showLineNumbers === "boolean"
          ? parsed.showLineNumbers
          : DEFAULT_SETTINGS.showLineNumbers,
      showRuledLines:
        typeof parsed.showRuledLines === "boolean"
          ? parsed.showRuledLines
          : DEFAULT_SETTINGS.showRuledLines,
      codeLineNumbers:
        typeof parsed.codeLineNumbers === "boolean"
          ? parsed.codeLineNumbers
          : DEFAULT_SETTINGS.codeLineNumbers,
      fontSize,
      spellCheck:
        typeof parsed.spellCheck === "boolean"
          ? parsed.spellCheck
          : DEFAULT_SETTINGS.spellCheck,
      wordWrap:
        typeof parsed.wordWrap === "boolean"
          ? parsed.wordWrap
          : DEFAULT_SETTINGS.wordWrap,
      tabSize: parsed.tabSize === 4 ? 4 : 2,
      shortcuts: {
        ...DEFAULT_SHORTCUTS,
        ...(parsed.shortcuts ?? {}),
      },
    };
  } catch {
    return { ...DEFAULT_SETTINGS, shortcuts: { ...DEFAULT_SHORTCUTS } };
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    /* ignore storage quota errors */
  }
}
