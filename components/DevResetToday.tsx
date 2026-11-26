import { Alert, StyleSheet } from 'react-native';

import { fonts, spacing, type ThemeColors } from '../constants/theme';
import { useAuth } from '../context/AuthContext';
import { useHistory } from '../context/HistoryContext';
import { useRound } from '../context/RoundContext';
import { useThemedStyles } from '../context/ThemeContext';
import { isServedFromDevServer } from '../lib/devServer';
import { todayKey } from '../lib/streak';
import { BodyText } from './BodyText';
import { PressableOpacity } from './PressableOpacity';

// A testing tool, shown only in development builds (see
// lib/devServer.ts, so players never see it). It removes
// today's round from this phone and empties the photo slots, so a full
// round can be played again while working on the result and scoring
// screens. It never touches the cloud: test while signed out, or a
// signed-in account will sync today's round straight back.
export function DevResetToday() {
  const styles = useThemedStyles(makeStyles);
  const { user } = useAuth();
  const { forgetDay } = useHistory();
  const { resetRound } = useRound();

  if (!isServedFromDevServer()) return null;

  function handlePress() {
    const warning = user
      ? "You're signed in, so your account still has today's round and will sync it back. Sign out first to test."
      : "Removes today's round and photos from this phone so you can play again.";
    Alert.alert('Reset today?', warning, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Reset',
        style: 'destructive',
        onPress: () => {
          forgetDay(todayKey());
          resetRound();
        },
      },
    ]);
  }

  return (
    <PressableOpacity onPress={handlePress} accessibilityRole="button" accessibilityLabel="Reset today, development only">
      <BodyText style={styles.label}>Reset today (development only)</BodyText>
    </PressableOpacity>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    label: {
      ...fonts.mono,
      fontSize: 13,
      color: colors.signal,
      textAlign: 'center',
      paddingVertical: spacing.md,
    },
  });
