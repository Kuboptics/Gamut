import { StyleSheet, Text, View } from 'react-native';

import { fonts, spacing, type ThemeColors } from '../constants/theme';
import { useHistory } from '../context/HistoryContext';
import { useThemedStyles } from '../context/ThemeContext';
import { cycleInfo, cycleLength } from '../lib/cycle';
import { getDailyTarget, getDailyTargetForKey } from '../lib/dailyColor';
import { todayKey } from '../lib/streak';

// A YYYY-MM-DD key `days` after `startKey`, computed in UTC so a daylight
// saving change can never skip or repeat a day.
function addDaysToKey(startKey: string, days: number): string {
  const [year, month, day] = startKey.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

function daysLeftText(daysLeft: number): string {
  if (daysLeft === 0) return 'Last day';
  return `${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} left`;
}

// Where today sits in the current cycle, as a strip rather than another
// line of text: "CYCLE 3", one thin segment per day, "9 days left".
// Every past day keeps its own color (full when you played it, dimmed
// when you missed it), so a finished cycle shows all its colors. Today is
// in today's color, and days to come are faint. Used under the screen titles on
// Progress and Friends.
export function CycleStrip() {
  const styles = useThemedStyles(makeStyles);
  const { history } = useHistory();
  const today = todayKey();
  const { cycleNumber, dayInCycle, daysLeft, startKey } = cycleInfo(today);
  const length = cycleLength(cycleNumber);
  const todayHex = getDailyTarget().hex;
  const dateKeys = Array.from({ length }, (_, index) => addDaysToKey(startKey, index));

  return (
    <View
      style={styles.strip}
      accessible
      accessibilityLabel={`Cycle ${cycleNumber}, day ${dayInCycle} of ${length}, ${daysLeftText(daysLeft)}`}
    >
      <Text style={styles.label}>CYCLE {cycleNumber}</Text>
      <View style={styles.segments}>
        {dateKeys.map((dateKey) => (
          <View
            key={dateKey}
            style={[
              styles.segment,
              dateKey === today
                ? { backgroundColor: todayHex }
                : dateKey < today
                  ? [{ backgroundColor: getDailyTargetForKey(dateKey).hex }, !history[dateKey] && styles.missed]
                  : styles.future,
            ]}
          />
        ))}
      </View>
      <Text style={styles.daysLeft}>{daysLeftText(daysLeft)}</Text>
    </View>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    strip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
    },
    label: {
      ...fonts.mono,
      fontSize: 12,
      letterSpacing: 1,
      color: colors.textPrimary,
    },
    segments: {
      flex: 1,
      flexDirection: 'row',
      gap: spacing.xs,
    },
    segment: {
      flex: 1,
      height: 4,
      borderRadius: 2,
    },
    // A missed day still shows its color, only fainter.
    missed: {
      opacity: 0.35,
    },
    future: {
      backgroundColor: colors.textPrimary + '1A',
    },
    daysLeft: {
      ...fonts.primary,
      fontSize: 13,
      color: colors.textMuted,
    },
  });
