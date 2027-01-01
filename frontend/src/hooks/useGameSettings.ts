import { useCallback, useEffect, useState } from 'react';
import { DEFAULT_GAME_SETTINGS, GameSettings } from '../types/settings';

const SETTINGS_STORAGE_KEY = 'keen_towers_settings_v1';

function loadInitialSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) {
      const legacyTheme = localStorage.getItem('keen_towers_theme');
      if (legacyTheme === 'dark' || legacyTheme === 'light') {
        return { ...DEFAULT_GAME_SETTINGS, theme: legacyTheme };
      }
      return DEFAULT_GAME_SETTINGS;
    }
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    return {
      ...DEFAULT_GAME_SETTINGS,
      ...parsed,
      defaultGridSize:
        typeof parsed.defaultGridSize === 'number' && parsed.defaultGridSize >= 4 && parsed.defaultGridSize <= 7
          ? parsed.defaultGridSize
          : DEFAULT_GAME_SETTINGS.defaultGridSize,
    };
  } catch {
    return DEFAULT_GAME_SETTINGS;
  }
}

let audioCtx: AudioContext | null = null;

export function playTactileClick(enabled: boolean): void {
  if (!enabled || typeof window === 'undefined') return;
  try {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    if (!audioCtx) audioCtx = new Ctor();
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume();
    }
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(340, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(160, audioCtx.currentTime + 0.045);
    gain.gain.setValueAtTime(0.06, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.05);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.055);
  } catch {
    // ignore audio restrictions
  }
}

export function useGameSettings() {
  const [settings, setSettings] = useState<GameSettings>(loadInitialSettings);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', settings.theme);
    localStorage.setItem('keen_towers_theme', settings.theme);
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  }, [settings]);

  const updateSettings = useCallback((patch: Partial<GameSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const resetSettings = useCallback(() => {
    setSettings(DEFAULT_GAME_SETTINGS);
  }, []);

  return {
    settings,
    updateSettings,
    resetSettings,
  };
}
