import { useCallback, useEffect, useState } from "react";
import {
  DEFAULT_SETTINGS,
  DEFAULT_SHORTCUTS,
  MAX_FONT_SIZE,
  MIN_FONT_SIZE,
  loadSettings,
  saveSettings,
  type AppSettings,
  type ShortcutAction,
} from "../utils/settings";

export function useSettings() {
  const [settings, setSettings] = useState<AppSettings>(loadSettings);

  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  const updateSetting = useCallback(
    <K extends keyof Omit<AppSettings, "shortcuts">>(
      key: K,
      value: AppSettings[K],
    ) => {
      setSettings(prev => ({ ...prev, [key]: value }));
    },
    [],
  );

  const updateShortcut = useCallback((action: ShortcutAction, binding: string) => {
    setSettings(prev => ({
      ...prev,
      shortcuts: {
        ...prev.shortcuts,
        [action]: binding,
      },
    }));
  }, []);

  const resetShortcuts = useCallback(() => {
    setSettings(prev => ({
      ...prev,
      shortcuts: { ...DEFAULT_SHORTCUTS },
    }));
  }, []);

  const resetAllSettings = useCallback(() => {
    setSettings({
      ...DEFAULT_SETTINGS,
      shortcuts: { ...DEFAULT_SHORTCUTS },
    });
  }, []);

  const zoomIn = useCallback(() => {
    setSettings(prev => ({
      ...prev,
      fontSize: Math.min(MAX_FONT_SIZE, prev.fontSize + 1),
    }));
  }, []);

  const zoomOut = useCallback(() => {
    setSettings(prev => ({
      ...prev,
      fontSize: Math.max(MIN_FONT_SIZE, prev.fontSize - 1),
    }));
  }, []);

  return {
    settings,
    updateSetting,
    updateShortcut,
    resetShortcuts,
    resetAllSettings,
    zoomIn,
    zoomOut,
  };
}
