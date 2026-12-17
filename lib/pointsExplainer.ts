// The "How points work" copy, kept as plain text so any screen can show
// it (the Progress tab and the Settings "How it works" card). Every number
// comes from lib/cycle.ts, so if a rule there ever changes, this text
// follows.

import { BADGE_THRESHOLDS, BASE_POINTS_PER_DAY, CYCLE_DAYS, type Badge } from './cycle';

// The most a day's score can add on top of the base points. A day's
// average score runs from 0 to 100, and pointsForDay in lib/cycle.ts
// adds it on as is (clamped to that range).
export const MAX_SCORE_BONUS = 100;

// The score used in the "Daily points" example line.
const EXAMPLE_SCORE = 80;

// How each medal is written on screen. (The code calls them badges; on
// screen they are medals.)
export const BADGE_NAMES: Record<Badge, string> = {
  bronze: 'Bronze',
  silver: 'Silver',
  gold: 'Gold',
  diamond: 'Diamond',
};

// 1900 -> "1,900". Done by hand rather than with toLocaleString so the
// result never depends on the phone's language.
export function formatPoints(points: number): string {
  return String(points).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export const POINTS_EXPLAINER_TITLE = 'How points work';

// Section headings that a screen may decorate (an icon, the medal row).
// Exported so a screen matches on these names instead of retyping them.
export const BADGES_SECTION_TITLE = 'Medals';
export const CROWN_SECTION_TITLE = 'Crown';
export const STREAK_SECTION_TITLE = 'Streak';

// The medals from lowest to highest, with each one's threshold already
// formatted ("1,250"). BADGE_THRESHOLDS lists them highest first.
export const BADGE_LADDER: readonly { badge: Badge; name: string; threshold: string }[] = BADGE_THRESHOLDS.slice()
  .reverse()
  .map((threshold) => ({
    badge: threshold.badge,
    name: BADGE_NAMES[threshold.badge],
    threshold: formatPoints(threshold.minPoints),
  }));

// The "Points and medals" paragraph in the Settings "How it works" card: a
// short summary of everything the Progress card explains.
export const SETTINGS_POINTS_AND_BADGES_BODY =
  `You get ${BASE_POINTS_PER_DAY} points just for playing, and your photos add up to ${MAX_SCORE_BONUS} more. ` +
  `Points reset every ${CYCLE_DAYS} days. ` +
  `Reach ${BADGE_LADDER.map((rung) => rung.threshold).join(', ')} points for ` +
  `${BADGE_LADDER.map((rung) => rung.name).join(', ')}. ` +
  "The friend with the most points wears a winner's border next cycle.";

// Kept short on purpose: one idea per section, plain words, and every
// number taken from lib/cycle.ts.
export const POINTS_EXPLAINER_SECTIONS: readonly { title: string; body: string }[] = [
  {
    title: 'Daily points',
    body:
      `You get ${BASE_POINTS_PER_DAY} points just for playing. ` +
      `Your photos add up to ${MAX_SCORE_BONUS} more: your round's score. ` +
      `So a round that scores ${EXAMPLE_SCORE} earns ${BASE_POINTS_PER_DAY} + ${EXAMPLE_SCORE} = ` +
      `${BASE_POINTS_PER_DAY + EXAMPLE_SCORE} points. A missed day earns 0.`,
  },
  {
    title: 'Cycles',
    body: `Every ${CYCLE_DAYS} days, points reset and a new cycle begins.`,
  },
  {
    title: BADGES_SECTION_TITLE,
    body: 'Reach these points before the cycle ends.',
  },
  {
    title: CROWN_SECTION_TITLE,
    body: "The friend with the most points wears a winner's border next cycle.",
  },
  {
    title: STREAK_SECTION_TITLE,
    body: 'Play every day to grow it. Pass or fail, it counts.',
  },
];
