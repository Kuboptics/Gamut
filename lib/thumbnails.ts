// Talks to the `thumbnails` Storage bucket in Supabase (see the SQL in
// the Stage 4/5 setup notes for the bucket + policies). Pure network/
// image-prep functions — no React here; context/SyncContext.tsx decides
// when to call these, and lib/leaderboard.ts decides when to read them
// back.
//
// Each round's photos live under that day's date:
// `${userId}/${dateKey}/${slot}.jpg` for slot 0, 1, 2. A new path every
// day means the Friends tab can never show yesterday's photo next to
// today's score (the photos upload a little after the score, sometimes
// minutes later if the app was closed), and no saved copy of an older
// file can be served in its place. After a successful upload, the
// player's older days are deleted, so the bucket still holds about one
// round per player.
//
// Players still on 1.1.0 upload to the old fixed path, `${userId}/0.jpg`
// and so on. Those files are shown only if they were saved today.

import * as ImageManipulator from 'expo-image-manipulator';
import { Image } from 'react-native';

import { supabase } from './supabase';

const BUCKET = 'thumbnails';

// If a single slot's network request stalls, this stops it from hanging
// the whole round's upload (and therefore the retry marker) forever.
const UPLOAD_TIMEOUT_MS = 30_000;

// This one file gets used two ways: a small 56pt square on the
// leaderboard row (see components/FriendThumbnails.tsx) and a
// full-screen resizeMode="contain" viewer (see components/
// PhotoViewerModal.tsx) — the viewer is what sets the real size floor
// here, not the leaderboard square. 1080 on the long edge is comfortably
// sharp full-screen on any current phone while staying a modest file
// size at 0.85 JPEG quality; older days are deleted after each upload, so
// the larger size doesn't accumulate.
const THUMBNAIL_LONG_EDGE = 1080;
const THUMBNAIL_QUALITY = 0.85;

export function thumbnailPath(userId: string, dateKey: string, slot: number): string {
  return `${userId}/${dateKey}/${slot}.jpg`;
}

// Where 1.1.0 and earlier saved photos, overwritten every day.
function legacyThumbnailPath(userId: string, slot: number): string {
  return `${userId}/${slot}.jpg`;
}

// Local midnight at the start of `dateKey`, in milliseconds.
function startOfDayMs(dateKey: string): number {
  const [year, month, day] = dateKey.split('-').map(Number);
  return new Date(year, month - 1, day).getTime();
}

// react-native's own Image.getSize, promisified — no new dependency.
// Needed because expo-image-manipulator's resize only clamps whichever
// dimension you give it (e.g. `{ width: 1080 }` on a portrait photo
// would leave its taller height uncapped) — measuring first lets
// prepareThumbnail below clamp whichever dimension is actually longest.
function getImageSize(uri: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    Image.getSize(uri, (width, height) => resolve({ width, height }), reject);
  });
}

// Shrinks and compresses one photo down to a JPEG file, the same
// expo-image-manipulator call app/preview.tsx already uses for sampling,
// just resized/compressed differently and saved to a file (rather than
// base64) since this copy needs to be uploaded as bytes.
async function prepareThumbnail(photoUri: string): Promise<string> {
  const { width, height } = await getImageSize(photoUri);
  const resize = width >= height ? { width: THUMBNAIL_LONG_EDGE } : { height: THUMBNAIL_LONG_EDGE };

  const manipulated = await ImageManipulator.manipulateAsync(photoUri, [{ resize }], {
    compress: THUMBNAIL_QUALITY,
    format: ImageManipulator.SaveFormat.JPEG,
  });
  return manipulated.uri;
}

// Rejects with a timeout error if `promise` hasn't settled within `ms`.
// Supabase's storage upload() doesn't accept an AbortSignal (only some of
// its other methods do), so this can't truly cancel a stalled upload
// request on the wire — it can only stop *this* function from waiting on
// it forever, which is what actually matters: a stuck slot must not block
// the other two slots or leave the round's retry marker hanging.
function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      }
    );
  });
}

// Resizes and uploads every photo in a round to that day's folder.
// Fire-and-forget from the caller's side (see SyncContext.pushThumbnails):
// a failure here just means friends don't see today's photos, nothing
// else in the app depends on it.
//
// Reads each file as an arrayBuffer, not a Blob. In React Native, a Blob
// from fetch(uri).blob() doesn't carry real bytes through supabase-js's
// upload() the way it does in a browser: the object gets created at the
// right path but its contents come out empty. arrayBuffer() reads the
// actual bytes, which is what Supabase's React Native docs use.
//
// The 3 slots are independent (Promise.allSettled): one slot failing
// doesn't abort the other two. If any slot fails, the whole call still
// throws, so the retry marker stays "not uploaded" and a later retry
// re-sends all 3 (safe, since upload() upserts). The error names which
// slots failed. Once all 3 are up, older days are cleaned up.
export async function uploadThumbnails(userId: string, dateKey: string, photoUris: string[]): Promise<void> {
  const results = await Promise.allSettled(
    photoUris.map(async (photoUri, slot) => {
      const path = thumbnailPath(userId, dateKey, slot);
      const controller = new AbortController();
      try {
        await withTimeout(
          (async () => {
            const thumbnailUri = await prepareThumbnail(photoUri);
            const arrayBuffer = await (await fetch(thumbnailUri, { signal: controller.signal })).arrayBuffer();
            const { error } = await supabase.storage
              .from(BUCKET)
              .upload(path, arrayBuffer, { contentType: 'image/jpeg', upsert: true });
            if (error) throw error;
          })(),
          UPLOAD_TIMEOUT_MS,
          `thumbnail upload for ${path}`
        );
      } catch (error) {
        controller.abort();
        console.warn('[thumbnails] upload failed for', path, error);
        throw error;
      }
      console.log('[thumbnails] upload succeeded for', path);
    })
  );

  const failedSlots = results
    .map((result, slot) => (result.status === 'rejected' ? slot : null))
    .filter((slot): slot is number => slot !== null);

  if (failedSlots.length > 0) {
    throw new Error(`Thumbnail upload failed for slot(s): ${failedSlots.join(', ')}`);
  }

  // A failed cleanup only leaves old files behind; it never affects
  // today's photos, so it never fails the upload.
  await removeOlderThumbnails(userId, dateKey).catch((error) => {
    console.warn('[thumbnails] cleanup of older days failed', error);
  });
}

// Deletes this player's photos from every day except `keepDateKey`,
// including the old fixed-path files from 1.1.0. Only ever touches the
// player's own folder (the storage rules allow nothing else). These are
// the server copies for the Friends tab only; the photos on the phone,
// used by the Progress day pages, are separate and never touched.
async function removeOlderThumbnails(userId: string, keepDateKey: string): Promise<void> {
  const { data: entries, error } = await supabase.storage.from(BUCKET).list(userId, { limit: 100 });
  if (error) throw error;

  const toRemove: string[] = [];
  for (const entry of entries ?? []) {
    // A folder (a day) has no id; a file has one.
    if (entry.id === null) {
      if (entry.name === keepDateKey) continue;
      const { data: files, error: listError } = await supabase.storage
        .from(BUCKET)
        .list(`${userId}/${entry.name}`, { limit: 20 });
      if (listError) throw listError;
      for (const file of files ?? []) toRemove.push(`${userId}/${entry.name}/${file.name}`);
    } else {
      // The old fixed-path files (0.jpg, 1.jpg, 2.jpg) from 1.1.0.
      toRemove.push(`${userId}/${entry.name}`);
    }
  }

  if (toRemove.length === 0) return;
  const { error: removeError } = await supabase.storage.from(BUCKET).remove(toRemove);
  if (removeError) throw removeError;
  console.log('[thumbnails] removed older files', toRemove.length);
}

// Signed links for today's photos of each player who played today, in
// slot order (an empty string where a photo hasn't arrived yet, so slots
// stay lined up with scores). Today's dated files come first; for a
// player whose dated files are missing (still on 1.1.0), the old
// fixed-path files are used only if they were saved today, so an older
// round's photos never show under today's score.
export async function fetchTodayThumbnails(
  userIds: string[],
  dateKey: string,
  photosPerRound: number
): Promise<Map<string, string[]>> {
  const byUser = new Map<string, string[]>();
  if (userIds.length === 0) return byUser;

  const slots = Array.from({ length: photosPerRound }, (_, slot) => slot);
  const datedPaths = userIds.flatMap((id) => slots.map((slot) => thumbnailPath(id, dateKey, slot)));
  const urlByPath = await signPaths(datedPaths);

  const missing: string[] = [];
  for (const id of userIds) {
    const urls = slots.map((slot) => urlByPath.get(thumbnailPath(id, dateKey, slot)) ?? '');
    byUser.set(id, urls);
    if (urls.every((url) => url === '')) missing.push(id);
  }

  // The 1.1.0 fallback: one listing per such player, to read when the
  // old files were saved.
  const dayStart = startOfDayMs(dateKey);
  const legacyPaths: string[] = [];
  await Promise.all(
    missing.map(async (id) => {
      const { data: entries, error } = await supabase.storage.from(BUCKET).list(id, { limit: 100 });
      if (error) return;
      for (const slot of slots) {
        const file = (entries ?? []).find((entry) => entry.id !== null && entry.name === `${slot}.jpg`);
        const savedAt = file?.updated_at ?? file?.created_at;
        if (savedAt && Date.parse(savedAt) >= dayStart) legacyPaths.push(legacyThumbnailPath(id, slot));
      }
    })
  );
  if (legacyPaths.length > 0) {
    const legacyUrls = await signPaths(legacyPaths);
    for (const id of missing) {
      byUser.set(
        id,
        slots.map((slot) => legacyUrls.get(legacyThumbnailPath(id, slot)) ?? '')
      );
    }
  }
  return byUser;
}

// Batch-mints short-lived signed links in one request. A path with no
// file (or any other per-file failure) is just missing from the map.
async function signPaths(paths: string[]): Promise<Map<string, string>> {
  const urlByPath = new Map<string, string>();
  if (paths.length === 0) return urlByPath;

  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(paths, 3600);
  if (error) return urlByPath;

  for (const result of data ?? []) {
    if (result.signedUrl && !result.error) {
      urlByPath.set(result.path ?? '', result.signedUrl);
    }
  }
  return urlByPath;
}
