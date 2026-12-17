import { cycleInfo, cycleRangeFor } from './cycle';
import { wonLastCycle } from './cycleResults';
import { fetchFriends } from './friends';
import { todayKey } from './streak';
import { supabase } from './supabase';

// The most rows one request returns (Supabase's default page). The last
// cycle is 10 days, so even 90 friends stay well under it; a full page
// means rows may be missing, and a wrong winner is worse than none.
const PAGE_LIMIT = 1000;

// Whether you won the cycle that just ended: the most points among you and
// your friends (lib/cycleResults.ts, wonLastCycle). Reads only that
// cycle's days. round_results' RLS only returns your own and your
// friends' rows, so the id list can't reach anyone else's.
export async function fetchMyWinnerStatus(userId: string): Promise<{ crowned: boolean }> {
  const today = todayKey();
  const lastCycle = cycleInfo(today).cycleNumber - 1;
  if (lastCycle < 1) return { crowned: false };

  const friendIds = (await fetchFriends(userId)).map((friend) => friend.userId);
  if (friendIds.length === 0) return { crowned: false };

  const { startKey, endKey } = cycleRangeFor(lastCycle);
  const { data, error } = await supabase
    .from('round_results')
    .select('user_id, date_key, average')
    .in('user_id', [userId, ...friendIds])
    .gte('date_key', startKey)
    .lte('date_key', endKey);
  if (error) throw error;
  if ((data ?? []).length >= PAGE_LIMIT) throw new Error('Too many rounds to read in one request');

  return { crowned: wonLastCycle(userId, friendIds, data ?? [], today) };
}
