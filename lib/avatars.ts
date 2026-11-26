// Profile photos, stored in the private `avatars` Storage bucket in
// Supabase. Each player has at most one file, at `${userId}/avatar.jpg`.
// Its storage rules let a player upload, replace and delete only their
// own photo, and see only their own and their accepted friends' photos.
//
// profiles.avatar_updated_at says whether a player has a photo (null
// means none) and when it last changed. Screens read it to know which
// photos to fetch, and a new value means a new photo, so the cached link
// for the old one is dropped.

import * as ImageManipulator from 'expo-image-manipulator';
import { useEffect, useState } from 'react';

import { supabase } from './supabase';
import { withTimeout } from './withTimeout';

const BUCKET = 'avatars';
// Shown at 72pt at most (a friend's profile), so 512px stays sharp on
// any phone while keeping each file small.
const AVATAR_PIXELS = 512;
const AVATAR_QUALITY = 0.8;
// Signed links last a day; a link is re-made when less than an hour is
// left, so a photo never breaks while a screen is open.
const LINK_SECONDS = 24 * 60 * 60;
const LINK_REFRESH_MARGIN_MS = 60 * 60 * 1000;
const UPLOAD_TIMEOUT_MS = 30_000;

export function avatarPath(userId: string): string {
  return `${userId}/avatar.jpg`;
}

// Cached signed links, keyed by user and photo version.
const linkCache = new Map<string, { url: string; expiresAt: number }>();

// Screens showing avatars listen here, so a photo you just changed in
// Settings shows up everywhere without a reload.
const listeners = new Set<() => void>();
function notifyAvatarsChanged() {
  for (const listener of listeners) listener();
}

// The signed photo link for each user who has a photo. Users without one
// are left out, so the caller shows their initials.
export async function fetchAvatarUrls(userIds: string[]): Promise<Record<string, string>> {
  const ids = Array.from(new Set(userIds.filter(Boolean)));
  if (ids.length === 0) return {};

  const { data, error } = await supabase.from('profiles').select('id, avatar_updated_at').in('id', ids);
  if (error) throw error;

  const result: Record<string, string> = {};
  const toSign: { id: string; key: string }[] = [];
  const now = Date.now();
  for (const row of (data ?? []) as { id: string; avatar_updated_at: string | null }[]) {
    if (!row.avatar_updated_at) continue;
    const key = `${row.id}:${row.avatar_updated_at}`;
    const cached = linkCache.get(key);
    if (cached && cached.expiresAt - now > LINK_REFRESH_MARGIN_MS) {
      result[row.id] = cached.url;
    } else {
      toSign.push({ id: row.id, key });
    }
  }

  if (toSign.length > 0) {
    const paths = toSign.map((item) => avatarPath(item.id));
    const { data: signed, error: signError } = await supabase.storage.from(BUCKET).createSignedUrls(paths, LINK_SECONDS);
    if (signError) throw signError;
    const urlByPath = new Map<string, string>();
    for (const entry of signed ?? []) {
      if (entry.signedUrl && !entry.error && entry.path) urlByPath.set(entry.path, entry.signedUrl);
    }
    for (const item of toSign) {
      const url = urlByPath.get(avatarPath(item.id));
      if (!url) continue;
      linkCache.set(item.key, { url, expiresAt: now + LINK_SECONDS * 1000 });
      result[item.id] = url;
    }
  }
  return result;
}

// The photo links for a set of users, kept up to date when you change
// your own photo. Starts empty, so initials show until photos arrive, and
// a failed fetch simply keeps the initials. A new refreshKey (say, a
// freshly loaded leaderboard) checks again for photos friends changed.
export function useAvatarUrls(userIds: string[], refreshKey?: unknown): Record<string, string> {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [changeCount, setChangeCount] = useState(0);
  const idsKey = Array.from(new Set(userIds.filter(Boolean))).sort().join(',');

  useEffect(() => {
    const listener = () => setChangeCount((count) => count + 1);
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);

  useEffect(() => {
    if (!idsKey) {
      setUrls({});
      return;
    }
    let cancelled = false;
    withTimeout(fetchAvatarUrls(idsKey.split(',')))
      .then((result) => {
        if (!cancelled) setUrls(result);
      })
      .catch((error) => console.warn('[avatars] fetch failed', error));
    return () => {
      cancelled = true;
    };
  }, [idsKey, changeCount, refreshKey]);

  return urls;
}

// Center-crops a picked photo to a square, shrinks it, uploads it as your
// photo (replacing any old one), then records the change on your profile.
export async function uploadAvatar(
  userId: string,
  picked: { uri: string; width: number; height: number }
): Promise<void> {
  const side = Math.min(picked.width, picked.height);
  const actions: ImageManipulator.Action[] = [];
  if (side > 0 && picked.width !== picked.height) {
    actions.push({
      crop: {
        originX: Math.floor((picked.width - side) / 2),
        originY: Math.floor((picked.height - side) / 2),
        width: side,
        height: side,
      },
    });
  }
  actions.push({ resize: { width: AVATAR_PIXELS, height: AVATAR_PIXELS } });
  const prepared = await ImageManipulator.manipulateAsync(picked.uri, actions, {
    compress: AVATAR_QUALITY,
    format: ImageManipulator.SaveFormat.JPEG,
  });

  // Bytes as an arrayBuffer, not a Blob: in React Native a Blob uploads
  // as an empty file (see lib/thumbnails.ts).
  await withTimeout(
    (async () => {
      const bytes = await (await fetch(prepared.uri)).arrayBuffer();
      const { error } = await supabase.storage
        .from(BUCKET)
        .upload(avatarPath(userId), bytes, { contentType: 'image/jpeg', upsert: true });
      if (error) throw error;
    })(),
    UPLOAD_TIMEOUT_MS
  );

  const { data: updated, error: profileError } = await supabase
    .from('profiles')
    .update({ avatar_updated_at: new Date().toISOString() })
    .eq('id', userId)
    .select('id');
  if (profileError) throw profileError;
  // An update that matched no row means the database refused it quietly.
  if (!updated || updated.length === 0) throw new Error('Profile update was not saved');
  notifyAvatarsChanged();
}

// Deletes your photo and clears it from your profile, so you show
// initials again.
export async function removeAvatar(userId: string): Promise<void> {
  const { data: updated, error: profileError } = await supabase
    .from('profiles')
    .update({ avatar_updated_at: null })
    .eq('id', userId)
    .select('id');
  if (profileError) throw profileError;
  // An update that matched no row means the database refused it quietly.
  if (!updated || updated.length === 0) throw new Error('Profile update was not saved');
  const { error } = await supabase.storage.from(BUCKET).remove([avatarPath(userId)]);
  if (error) console.warn('[avatars] file delete failed', error);
  notifyAvatarsChanged();
}
