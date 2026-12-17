import { cycleInfo, cyclePoints, cycleRangeFor } from './cycle';
import { wonLastCycle } from './cycleResults';
import { fetchFriends } from './friends';
import { todayKey } from './streak';
import { supabase } from './supabase';

// The most rows one request returns (Supabase's default page). The last
// cycle is 10 days, so even 90 friends stay well under it; a full page
// means rows may be missing, and a wrong winner is worse than none.
const PAGE_LIMIT = 1000;

// The cycle that just ended, as the server has it: whether you won it (the
// most points among you and your friends, lib/cycleResults.ts,
// wonLastCycle) and your points in it, from your saved rounds (so a new
// phone whose history hasn't synced yet still gets the right medal).
// Reads only that cycle's days. round_results' RLS only returns your own
// and your friends' rows, so the id list can't reach anyone else's.
export async function fetchLastCycleStatus(userId: string): Promise<{ crowned: boolean; points: number }> {
  const today = todayKey();
  const lastCycle = cycleInfo(today).cycleNumber - 1;
  if (lastCycle < 1) return { crowned: false, points: 0 };

  const friendIds = (await fetchFriends(userId)).map((friend) => friend.userId);
  const { startKey, endKey } = cycleRangeFor(lastCycle);
  const { data, error } = await supabase
    .from('round_results')
    .select('user_id, date_key, average')
    .in('user_id', [userId, ...friendIds])
    .gte('date_key', startKey)
    .lte('date_key', endKey);
  if (error) throw error;
  const rows = data ?? [];
  if (rows.length >= PAGE_LIMIT) throw new Error('Too many rounds to read in one request');

  return {
    crowned: wonLastCycle(userId, friendIds, rows, today),
    points: cyclePoints(
      rows.filter((row) => row.user_id === userId),
      lastCycle
    ),
  };
}
