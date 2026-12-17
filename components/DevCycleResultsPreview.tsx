import { useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';

import { darkColors, fonts, spacing, type ThemeColors } from '../constants/theme';
import { useHistory } from '../context/HistoryContext';
import { useTheme, useThemedStyles } from '../context/ThemeContext';
import { BADGE_THRESHOLDS, cycleInfo, type Badge } from '../lib/cycle';
import { lastCycleResult } from '../lib/cycleResults';
import { isServedFromDevServer } from '../lib/devServer';
import { todayKey } from '../lib/streak';
import { WINNER_BORDER_NAMES } from '../lib/winnerBorders';
import { setWinnerPreview, useWinnerPreview } from '../lib/winnerPreview';
import { BorderPicker } from './BorderPicker';
import { CycleResultsMoment, MEDAL_NAMES } from './CycleResultsMoment';
import { PressableOpacity } from './PressableOpacity';

// A testing tool, shown only in development builds (like DevResetToday):
// play the cycle results moment with any medal, with or without the
// crown, and try every border on your own avatar without having won.
// "Pretend I'm the winner" puts the chosen border and crown on your
// avatar everywhere in the app, on this phone only. Nothing here is ever
// sent to Supabase, so friends never see it.

// Tap the medal row to go through these in turn.
const MEDAL_CHOICES: (Badge | null)[] = [null, 'bronze', 'silver', 'gold', 'diamond'];

type DevCycleResultsPreviewProps = {
  name: string;
  url?: string;
};

export function DevCycleResultsPreview({ name, url }: DevCycleResultsPreviewProps) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const { history } = useHistory();
  const preview = useWinnerPreview();
  const [medal, setMedal] = useState<Badge | null>('gold');
  const [won, setWon] = useState(true);
  const [momentOpen, setMomentOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);

  if (!isServedFromDevServer()) return null;

  const switchColors = {
    trackColor: { false: colors.textPrimary + '26', true: darkColors.medalGold },
    thumbColor: '#FFFFFF',
    ios_backgroundColor: colors.textPrimary + '26',
  };
  // Your real points for last cycle, from the rounds saved on this phone.
  const rows = Object.entries(history).map(([dateKey, record]) => ({
    date_key: dateKey,
    average: record.scores.length
      ? Math.round(record.scores.reduce((sum, score) => sum + score, 0) / record.scores.length)
      : 0,
  }));
  const real = lastCycleResult(rows, cycleInfo(todayKey()).cycleNumber);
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

      <View style={styles.row}>
        <Text style={styles.label}>Pretend I&apos;m the winner</Text>
        <Switch value={preview.enabled} onValueChange={(enabled) => setWinnerPreview({ enabled })} {...switchColors} />
      </View>

      <PressableOpacity onPress={() => setPickerOpen(true)} accessibilityRole="button" style={styles.row}>
        <Text style={styles.label}>Border</Text>
        <Text style={styles.value}>{WINNER_BORDER_NAMES[preview.border]}</Text>
      </PressableOpacity>

      <CycleResultsMoment
        visible={momentOpen}
        cycle={real.cycle}
        points={points}
        medal={medal}
        crowned={won}
        currentBorder={preview.border}
        name={name}
        url={url}
        onSelect={(border) => {
          setWinnerPreview({ border });
          setMomentOpen(false);
        }}
        onClose={() => setMomentOpen(false)}
      />
      <BorderPicker
        visible={pickerOpen}
        current={preview.border}
        wonCycle={real.cycle}
        name={name}
        url={url}
        onWear={(border) => {
          setWinnerPreview({ border });
          setPickerOpen(false);
        }}
        onClose={() => setPickerOpen(false)}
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
