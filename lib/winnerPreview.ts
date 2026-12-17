import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

import { isServedFromDevServer } from './devServer';
import { isWinnerBorderId, type WinnerBorderId } from './winnerBorders';

// The dev-only "Winner preview" (Settings, Gamut Dev only, see
// components/DevWinnerPreview.tsx): pretend you won last cycle and try
// each border on your own avatar. It lives only on this phone and is
// never sent to Supabase, so friends never see a border that wasn't won.

export type WinnerPreview = { enabled: boolean; border: WinnerBorderId };

const STORAGE_KEY = 'gamut.dev.winnerPreview';
let preview: WinnerPreview = { enabled: false, border: 'gilded' };
const listeners = new Set<() => void>();

export function getWinnerPreview(): WinnerPreview {
  // Players' apps never run from the dev server, so for them the preview
  // is always off, whatever might be stored.
  return isServedFromDevServer() ? preview : { enabled: false, border: 'gilded' };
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
      border: isWinnerBorderId(saved.border) ? saved.border : 'gilded',
    };
    for (const listener of listeners) listener();
  } catch {
    // A broken saved value just leaves the preview off.
  }
}

// The current preview, redrawn when it changes.
export function useWinnerPreview(): WinnerPreview {
  const [, setVersion] = useState(0);
  useEffect(() => {
    const listener = () => setVersion((version) => version + 1);
    listeners.add(listener);
    loadWinnerPreview();
    return () => {
      listeners.delete(listener);
    };
  }, []);
  return getWinnerPreview();
}
