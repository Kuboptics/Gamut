// Announces each new Gamut version once, by push, to players still on an
// older one. Run every 15 minutes by pg_cron (see the
// 20261213120100_schedule_notify_app_update migration).
//
// It needs no secret: whoever calls it, it only ever acts on what Apple's
// public lookup says, and only once per version (app_update_notices
// remembers what was already announced). A call when nothing is new does
// nothing. That's why it's deployed with --no-verify-jwt.

import { createClient } from 'jsr:@supabase/supabase-js@2';

import { pickRecipients, shouldAnnounce } from './recipients.ts';

const LOOKUP_URL = 'https://itunes.apple.com/lookup?id=6791673520';
const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const EXPO_BATCH_SIZE = 100; // Expo's push API limit per request.
const PAGE_SIZE = 1000; // Supabase's row limit per request.

const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  // service_role: needed to read every player's push token (clients can't).
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
);

type ExpoPushTicket = {
  status: 'ok' | 'error';
  details?: { error?: string };
};

function chunk<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

// The version Apple's App Store currently offers, or null if Apple
// didn't answer properly. The time in the address avoids a cached answer.
async function fetchStoreVersion(): Promise<string | null> {
  const response = await fetch(`${LOOKUP_URL}&t=${Date.now()}`);
  if (!response.ok) return null;
  const data = await response.json();
  const version = data?.results?.[0]?.version;
  return typeof version === 'string' ? version : null;
}

Deno.serve(async () => {
  const storeVersion = await fetchStoreVersion();
  if (!storeVersion) return new Response('ok: no store version', { status: 200 });

  const { data: notices, error: noticesError } = await supabase.from('app_update_notices').select('version');
  if (noticesError) throw noticesError;
  const announced = (notices ?? []).map((row) => row.version as string);
  if (!shouldAnnounce(storeVersion, announced)) {
    return new Response(`ok: nothing new (${storeVersion})`, { status: 200 });
  }

  // Claim the version before sending anything. If two runs overlap, only
  // the one whose insert actually lands gets a row back and sends.
  const { data: claimed, error: claimError } = await supabase
    .from('app_update_notices')
    .upsert({ version: storeVersion }, { onConflict: 'version', ignoreDuplicates: true })
    .select('version');
  if (claimError) throw claimError;
  if (!claimed || claimed.length === 0) {
    return new Response('ok: already claimed by another run', { status: 200 });
  }

  // Supabase returns at most 1000 rows per request, so read page by page.
  const profiles: { expo_push_token: string | null; app_version: string | null }[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data: page, error: profilesError } = await supabase
      .from('profiles')
      .select('expo_push_token, app_version')
      .eq('notifications_enabled', true)
      .not('expo_push_token', 'is', null)
      .order('id')
      .range(from, from + PAGE_SIZE - 1);
    if (profilesError) throw profilesError;
    profiles.push(...(page ?? []));
    if (!page || page.length < PAGE_SIZE) break;
  }

  const tokens = pickRecipients(profiles, storeVersion);
  const messages = tokens.map((token) => ({
    to: token,
    title: 'Gamut',
    body: `Gamut ${storeVersion} is out. Update from the App Store.`,
    data: { type: 'app-update', version: storeVersion },
    sound: 'default',
  }));

  const staleTokens: string[] = [];
  for (const batch of chunk(messages, EXPO_BATCH_SIZE)) {
    const response = await fetch(EXPO_PUSH_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(batch),
    });
    // An odd answer from Expo (no tickets) just means no stale tokens to prune.
    const { data: tickets } = (await response.json().catch(() => ({}))) as { data?: ExpoPushTicket[] };
    (tickets ?? []).forEach((ticket, index) => {
      if (ticket.status === 'error' && ticket.details?.error === 'DeviceNotRegistered') {
        staleTokens.push(batch[index].to);
      }
    });
  }

  // Forget tokens of phones that uninstalled Gamut, same as notify-friends.
  if (staleTokens.length > 0) {
    const { error: pruneError } = await supabase
      .from('profiles')
      .update({ expo_push_token: null })
      .in('expo_push_token', staleTokens);
    if (pruneError) throw pruneError;
  }

  const sent = messages.length - staleTokens.length;
  await supabase.from('app_update_notices').update({ recipients: sent }).eq('version', storeVersion);
  return new Response(`ok: announced ${storeVersion} to ${sent}`, { status: 200 });
});
