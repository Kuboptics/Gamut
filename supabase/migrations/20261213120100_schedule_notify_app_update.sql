-- New version push, part 2 of 2 (run last: after the app update is out
-- and the notify-app-update Edge Function is deployed).
--
-- Every 15 minutes, call the function. It asks Apple which version is in
-- the store and pushes it once to players still behind; when nothing is
-- new it does nothing. pg_net (already installed) makes the web call,
-- pg_cron (installed here) is the timer.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'notify-app-update',
  '*/15 * * * *',
  $$
  select net.http_post(
    url := 'https://zcmeamkeabxhlwkjhbmg.supabase.co/functions/v1/notify-app-update',
    headers := '{"Content-Type": "application/json"}'::jsonb,
    body := '{}'::jsonb,
    -- Wait up to 60 s, so a long send is never cut off halfway.
    timeout_milliseconds := 60000
  );
  $$
);

-- To stop it: select cron.unschedule('notify-app-update');
