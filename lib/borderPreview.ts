import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useSyncExternalStore } from 'react';

import { BORDERS, type BorderId } from './borders';
import { isServedFromDevServer } from './devServer';

// The dev-only border preview (Settings, Gamut Dev only, see
// components/DevCycleResultsPreview.tsx): wear any border on your own
// avatar, and unlock every border in the borders grid, without having won
// or played for it. It lives only on this phone and is never sent to
// Supabase, so friends never see a border that wasn't earned.

export type BorderPreview = {
  // The border your own avatar wears everywhere, or null for your real one.
  border: BorderId | null;
  // Every border shows as unlocked in Settings' borders grid.
  unlockAll: boolean;
};

const STORAGE_KEY = 'gamut.dev.borderPreview';
const OFF: BorderPreview = { border: null, unlockAll: false };
let preview: BorderPreview = OFF;
const listeners = new Set<() => void>();

function isBorderId(value: unknown): value is BorderId {
  return typeof value === 'string' && (BORDERS as readonly string[]).includes(value);
}

export function getBorderPreview(): BorderPreview {
  // Players' apps never run from the dev server, so for them the preview
  // is always off, whatever might be stored.
  return isServedFromDevServer() ? preview : OFF;
}

export function setBorderPreview(next: Partial<BorderPreview>): void {
  preview = { ...preview, ...next };
  AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(preview)).catch(() => {});
  for (const listener of listeners) listener();
}

// Reads the saved preview once, when the app starts.
let loaded = false;
export async function loadBorderPreview(): Promise<void> {
  if (loaded || !isServedFromDevServer()) return;
  loaded = true;
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw) as Partial<BorderPreview>;
    preview = {
      border: isBorderId(saved.border) ? saved.border : null,
      unlockAll: saved.unlockAll === true,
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
export function useBorderPreview(): BorderPreview {
  useEffect(() => {
    loadBorderPreview();
  }, []);
  return useSyncExternalStore(subscribe, getBorderPreview);
}
