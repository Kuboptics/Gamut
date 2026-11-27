// supabase/functions/delete-account/index.ts
//
// Permanently deletes the signed-in user's OWN account.
// Called by the app (while still logged in) via
// supabase.functions.invoke('delete-account').

import { createClient } from 'jsr:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  const json = (body: unknown, status: number) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) return json({ error: 'missing authorization header' }, 401);
    const token = authHeader.replace('Bearer ', '');

    const admin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    );

    const { data: userData, error: userError } = await admin.auth.getUser(token);
    if (userError || !userData?.user) {
      return json({ error: 'invalid or expired token' }, 401);
    }
    const userId = userData.user.id;

    // Their round photos: the old fixed files (0.jpg, 1.jpg, 2.jpg) and
    // every dated day folder (userId/YYYY-MM-DD/0.jpg...).
    try {
      const thumbnailPaths = [`${userId}/0.jpg`, `${userId}/1.jpg`, `${userId}/2.jpg`];
      const { data: entries } = await admin.storage.from('thumbnails').list(userId, { limit: 1000 });
      for (const entry of entries ?? []) {
        if (entry.id !== null) continue; // files are covered above
        const { data: files } = await admin.storage
          .from('thumbnails')
          .list(`${userId}/${entry.name}`, { limit: 100 });
        for (const file of files ?? []) thumbnailPaths.push(`${userId}/${entry.name}/${file.name}`);
      }
      const { error: storageError } = await admin.storage.from('thumbnails').remove(thumbnailPaths);
      if (storageError) {
        console.error('thumbnail cleanup failed for', userId, storageError.message);
      }
    } catch (thumbnailError) {
      console.error('thumbnail cleanup failed for', userId, thumbnailError);
    }

    // Their profile photo, if they had one. Removing a file that doesn't
    // exist is not an error, so this is safe for everyone.
    const { error: avatarError } = await admin.storage
      .from('avatars')
      .remove([`${userId}/avatar.jpg`]);
    if (avatarError) {
      console.error('avatar cleanup failed for', userId, avatarError.message);
    }

    const { error: deleteError } = await admin.auth.admin.deleteUser(userId);
    if (deleteError) return json({ error: 'account deletion failed' }, 500);

    return json({ ok: true }, 200);
  } catch (err) {
    console.error('delete-account error:', err);
    return json({ error: 'unexpected server error' }, 500);
  }
});
