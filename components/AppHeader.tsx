import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { fonts, spacing, type ThemeColors } from '../constants/theme';
import { useThemedStyles } from '../context/ThemeContext';
import { cycleInfo } from '../lib/cycle';
import { todayKey } from '../lib/streak';

// The top bar of every tab screen (see app/(tabs)/index.tsx, progress.tsx,
// friends.tsx, settings.tsx): the spaced GAMUT wordmark on the left and,
// on the right, where today sits in the current cycle, in the monospaced
// camera-readout voice. The countdown to the next color lives on Today
// itself, next to the color it counts down for.
//
// Transparent, so the day's ambient glow (components/AmbientBackground.tsx)
// shows through behind it on screens that draw one.
//
// The inset comes from useSafeAreaInsets() (the one app-wide value, known
// before the first render) as plain padding, not from the native
// SafeAreaView component. The native one measures its own position on
// screen, and a tab that has never been shown isn't on screen yet, so on
// that tab's first frame it could report 0 and then jump the whole screen
// down by the notch height a frame later.
// showMeta: false hides the cycle and day on the right, for a screen that
// already shows where you are in the cycle itself (Progress).
export function AppHeader({ showMeta = true }: { showMeta?: boolean } = {}) {
  const styles = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const { cycleNumber, dayInCycle } = cycleInfo(todayKey());

  return (
    <View style={[styles.topBar, { paddingTop: insets.top + spacing.lg }]}>
      <Text style={styles.wordmark} accessibilityRole="header" accessibilityLabel="Gamut">
        GAMUT
      </Text>
      {showMeta && (
        <View accessible accessibilityLabel={`Cycle ${cycleNumber}, day ${dayInCycle}`}>
          <Text style={styles.meta}>CYCLE {cycleNumber}</Text>
          <Text style={styles.meta}>DAY {dayInCycle}</Text>
        </View>
      )}
    </View>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    topBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 22,
      paddingBottom: spacing.lg,
    },
    // Wide letter spacing turns the five capitals into a quiet mark, the
    // way a camera body carries its name.
    wordmark: {
      ...fonts.primary,
      fontSize: 19,
      letterSpacing: 8,
      color: colors.textPrimary,
    },
    meta: {
      ...fonts.primary,
      fontSize: 13,
      lineHeight: 18,
      letterSpacing: 1.5,
      color: colors.textPrimary,
      textAlign: 'left',
    },
  });
