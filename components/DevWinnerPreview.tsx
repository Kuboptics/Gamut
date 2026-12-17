import { useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';

import { fonts, spacing, type ThemeColors } from '../constants/theme';
import { useHistory } from '../context/HistoryContext';
import { useTheme, useThemedStyles } from '../context/ThemeContext';
import { cycleInfo, cyclePoints } from '../lib/cycle';
import { isServedFromDevServer } from '../lib/devServer';
import { todayKey } from '../lib/streak';
import { WINNER_BORDER_NAMES } from '../lib/winnerBorders';
import { setWinnerPreview, useWinnerPreview } from '../lib/winnerPreview';
import { BorderPicker } from './BorderPicker';
import { PressableOpacity } from './PressableOpacity';
import { WinnerMoment } from './WinnerMoment';

// A testing tool, shown only in development builds (like DevResetToday):
// play the winner moment and try every border on your own avatar without
// having won. "Pretend I'm the winner" puts the chosen border and crown on
// your avatar everywhere in the app, on this phone only. Nothing here is
// ever sent to Supabase, so friends never see it.

// Points shown in the moment when you have none for last cycle on this
// phone, so the count-up still has something to count.
const SAMPLE_POINTS = 1240;

type DevWinnerPreviewProps = {
  name: string;
  url?: string;
};

export function DevWinnerPreview({ name, url }: DevWinnerPreviewProps) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const { history } = useHistory();
  const preview = useWinnerPreview();
  const [momentOpen, setMomentOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);

  if (!isServedFromDevServer()) return null;

  const wonCycle = cycleInfo(todayKey()).cycleNumber - 1;
  // Your real points for last cycle, from the rounds saved on this phone.
  const rows = Object.entries(history).map(([dateKey, record]) => ({
    date_key: dateKey,
    average: record.scores.length
      ? Math.round(record.scores.reduce((sum, score) => sum + score, 0) / record.scores.length)
      : 0,
  }));
  const points = cyclePoints(rows, wonCycle) || SAMPLE_POINTS;

  return (
    <View style={styles.box}>
      <Text style={styles.title}>Winner preview (development only)</Text>

      <View style={styles.row}>
        <Text style={styles.label}>Pretend I&apos;m the winner</Text>
        <Switch
          value={preview.enabled}
          onValueChange={(enabled) => setWinnerPreview({ enabled })}
          trackColor={{ false: colors.textPrimary + '26', true: colors.medalGold }}
          thumbColor="#FFFFFF"
          ios_backgroundColor={colors.textPrimary + '26'}
        />
      </View>

      <PressableOpacity onPress={() => setPickerOpen(true)} accessibilityRole="button" style={styles.row}>
        <Text style={styles.label}>Border</Text>
        <Text style={styles.value}>{WINNER_BORDER_NAMES[preview.border]}</Text>
      </PressableOpacity>

      <PressableOpacity onPress={() => setMomentOpen(true)} accessibilityRole="button" style={styles.row}>
        <Text style={styles.label}>Play winner moment</Text>
        <Text style={styles.value}>Cycle {wonCycle}</Text>
      </PressableOpacity>

      <WinnerMoment
        visible={momentOpen}
        wonCycle={wonCycle}
        points={points}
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
        wonCycle={wonCycle}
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
    value: {
      ...fonts.mono,
      fontSize: 13,
      color: colors.textMuted,
    },
  });
