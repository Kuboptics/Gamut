import AsyncStorage from '@react-native-async-storage/async-storage';
import { useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';

import { darkColors, fonts, spacing, type ThemeColors } from '../constants/theme';
import { useAuth } from '../context/AuthContext';
import { useHistory } from '../context/HistoryContext';
import { cycleResultsSeenKey, historyRows } from '../hooks/useCycleResults';
import { useTheme, useThemedStyles } from '../context/ThemeContext';
import { BADGE_THRESHOLDS, cycleInfo, type Badge } from '../lib/cycle';
import { lastCycleResult } from '../lib/cycleResults';
import { isServedFromDevServer } from '../lib/devServer';
import { todayKey } from '../lib/streak';
import { setBorderPreview, useBorderPreview } from '../lib/borderPreview';
import { BORDER_NAMES, BORDERS, type BorderId } from '../lib/borders';
import { CycleResultsMoment, MEDAL_NAMES } from './CycleResultsMoment';
import { PressableOpacity } from './PressableOpacity';

// A testing tool, shown only in development builds (like DevResetToday):
// play the cycle results moment with any medal, with or without the
// crown, wear any border on your own avatar everywhere in the app, and
// unlock every border in your profile's borders grid, all on this phone
// only. Nothing here is ever sent to Supabase, so friends never see it.

// Tap the medal row to go through these in turn.
const MEDAL_CHOICES: (Badge | null)[] = [null, 'bronze', 'silver', 'gold', 'diamond'];
// Tap the border row to go through these in turn (null: your real one).
const BORDER_CHOICES: (BorderId | null)[] = [null, ...BORDERS];

export function DevCycleResultsPreview() {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const { history } = useHistory();
  const preview = useBorderPreview();
  const [medal, setMedal] = useState<Badge | null>('gold');
  const [won, setWon] = useState(true);
  const [momentOpen, setMomentOpen] = useState(false);
  const { user } = useAuth();
  const [realReset, setRealReset] = useState(false);

  if (!isServedFromDevServer()) return null;

  const switchColors = {
    trackColor: { false: colors.textPrimary + '26', true: darkColors.medalGold },
    thumbColor: '#FFFFFF',
    ios_backgroundColor: colors.textPrimary + '26',
  };
  // Your real points for last cycle, from the rounds saved on this phone.
  const real = lastCycleResult(historyRows(history), cycleInfo(todayKey()).cycleNumber);
  // Points that fit the chosen medal: your real ones if they earn it,
  // otherwise a little over that medal's threshold.
  const threshold = medal ? (BADGE_THRESHOLDS.find((item) => item.badge === medal)?.minPoints ?? 0) : 180;
  const points = real.medal === medal && real.points > 0 ? real.points : threshold + 40;

  return (
    <View style={styles.box}>
      <Text style={styles.title}>Cycle results preview (development only)</Text>

      <PressableOpacity
        onPress={() => setMedal(MEDAL_CHOICES[(MEDAL_CHOICES.indexOf(medal) + 1) % MEDAL_CHOICES.length])}
        accessibilityRole="button"
        style={styles.row}
      >
        <Text style={styles.label}>Medal</Text>
        <Text style={styles.value}>{medal ? MEDAL_NAMES[medal] : 'None'}</Text>
      </PressableOpacity>

      <View style={styles.row}>
        <Text style={styles.label}>I won the cycle</Text>
        <Switch value={won} onValueChange={setWon} {...switchColors} />
      </View>

      <PressableOpacity
        onPress={() => setMomentOpen(true)}
        disabled={!medal && !won}
        accessibilityRole="button"
        style={styles.row}
      >
        <Text style={[styles.label, !medal && !won && styles.disabled]}>Play cycle results</Text>
        <Text style={styles.value}>Cycle {real.cycle}</Text>
      </PressableOpacity>

      {/* The real moment on Today plays once per cycle; this lets it play
          again (on the next launch), with your real medal and win. */}
      <PressableOpacity
        onPress={() => {
          AsyncStorage.removeItem(cycleResultsSeenKey(user?.id ?? null))
            .then(() => setRealReset(true))
            .catch(() => {});
        }}
        accessibilityRole="button"
        style={styles.row}
      >
        <Text style={styles.label}>Replay real results</Text>
        <Text style={styles.value}>{realReset ? 'On next launch' : 'Reset'}</Text>
      </PressableOpacity>

      <PressableOpacity
        onPress={() =>
          setBorderPreview({
            border: BORDER_CHOICES[(BORDER_CHOICES.indexOf(preview.border) + 1) % BORDER_CHOICES.length],
          })
        }
        accessibilityRole="button"
        style={styles.row}
      >
        <Text style={styles.label}>Wear border</Text>
        <Text style={styles.value}>{preview.border ? BORDER_NAMES[preview.border] : 'My real one'}</Text>
      </PressableOpacity>

      <View style={styles.row}>
        <Text style={styles.label}>Unlock all borders</Text>
        <Switch
          value={preview.unlockAll}
          onValueChange={(unlockAll) => setBorderPreview({ unlockAll })}
          {...switchColors}
        />
      </View>

      <CycleResultsMoment
        visible={momentOpen}
        cycle={real.cycle}
        points={points}
        medal={medal}
        crowned={won}
        onClose={() => setMomentOpen(false)}
      />
    </View>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    box: {
      marginTop: spacing.lg,
      paddingTop: spacing.md,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.signal,
    },
    title: {
      ...fonts.mono,
      fontSize: 13,
      color: colors.signal,
      textAlign: 'center',
      paddingBottom: spacing.sm,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      minHeight: 44,
    },
    label: {
      ...fonts.primary,
      fontSize: 15,
      color: colors.textPrimary,
    },
    disabled: {
      color: colors.textMuted,
    },
    value: {
      ...fonts.mono,
      fontSize: 13,
      color: colors.textMuted,
    },
  });
