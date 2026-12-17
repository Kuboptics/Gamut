import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useSyncExternalStore } from 'react';

import { isServedFromDevServer } from './devServer';
import { isWinnerBorderId, type WinnerBorderId } from './winnerBorders';

// The dev-only "Winner preview" (Settings, Gamut Dev only, see
// components/DevCycleResultsPreview.tsx): pretend you won last cycle and try
// each border on your own avatar. It lives only on this phone and is
// never sent to Supabase, so friends never see a border that wasn't won.

export type WinnerPreview = { enabled: boolean; border: WinnerBorderId };

const STORAGE_KEY = 'gamut.dev.winnerPreview';
const OFF: WinnerPreview = { enabled: false, border: 'starlight' };
let preview: WinnerPreview = OFF;
const listeners = new Set<() => void>();

export function getWinnerPreview(): WinnerPreview {
  // Players' apps never run from the dev server, so for them the preview
  // is always off, whatever might be stored.
  return isServedFromDevServer() ? preview : OFF;
}

export function setWinnerPreview(next: Partial<WinnerPreview>): void {
  preview = { ...preview, ...next };
  AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(preview)).catch(() => {});
  for (const listener of listeners) listener();
}

// Reads the saved preview once, when the app starts.
let loaded = false;
export async function loadWinnerPreview(): Promise<void> {
  if (loaded || !isServedFromDevServer()) return;
  loaded = true;
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw) as Partial<WinnerPreview>;
    preview = {
      enabled: saved.enabled === true,
      border: isWinnerBorderId(saved.border) ? saved.border : 'starlight',
    };
    for (const listener of listeners) listener();
  } catch {
    // A broken saved value just leaves the preview off.
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

// The current preview, redrawn when it changes. useSyncExternalStore is
// React's own way to read a value kept outside components; reading it
// directly would let the React Compiler keep showing an old value.
export function useWinnerPreview(): WinnerPreview {
  useEffect(() => {
    loadWinnerPreview();
  }, []);
  return useSyncExternalStore(subscribe, getWinnerPreview);
}
