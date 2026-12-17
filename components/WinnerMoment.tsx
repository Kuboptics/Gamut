import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { darkColors, fonts, spacing } from '../constants/theme';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { PressableOpacity } from './PressableOpacity';
import { PrimaryButton } from './PrimaryButton';
import { GoldCrown } from './WinnerBorder';

// The winner moment: shown once, over Today, to the player(s) who won the
// cycle that just ended (see
// docs/superpowers/specs/2026-12-17-cycle-winner-crown-design.md and
// section 1 of docs/mockups/crown-winner.html).
//
// The sequence, in seconds from opening:
//   0.0 to 0.6  the crown's outline draws itself
//   0.6 to 0.8  gold fills it in
//   0.8 to 1.4  "WINNER · CYCLE N" appears and the points count up
//   1.6         "Good luck in Cycle N+1." and a success haptic
//   1.9         the two buttons
// With Reduce Motion on, everything is simply there, and the haptic still
// plays. The moment is always drawn dark (gold on black), whatever the
// app's theme, like a stage.

const GOLD = darkColors.medalGold;
const GOLD_LIGHT = '#D9BE7E';
const CROWN_WIDTH = 120;
const COUNT_START_MS = 800;
const COUNT_MS = 600;
const LUCK_MS = 1600;
const BUTTONS_MS = 1900;

type WinnerMomentProps = {
  visible: boolean;
  // The cycle that was won.
  wonCycle: number;
  // Your points in that cycle.
  points: number;
  onChooseBorder: () => void;
  onClose: () => void;
};

export function WinnerMoment({ visible, wonCycle, points, onChooseBorder, onClose }: WinnerMomentProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      {/* Mounted only while open, so the sequence starts fresh each time. */}
      {visible && (
        <MomentContent wonCycle={wonCycle} points={points} onChooseBorder={onChooseBorder} onClose={onClose} />
      )}
    </Modal>
  );
}

function MomentContent({ wonCycle, points, onChooseBorder, onClose }: Omit<WinnerMomentProps, 'visible'>) {
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const draw = useSharedValue(0);
  const fill = useSharedValue(0);
  const title = useSharedValue(0);
  const luck = useSharedValue(0);
  const buttons = useSharedValue(0);
  const [shownPoints, setShownPoints] = useState(0);

  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    let frame = 0;
    // The haptic lands with "Good luck", the emotional beat.
    timers.push(
      setTimeout(
        () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}),
        reducedMotion ? 0 : LUCK_MS
      )
    );

    if (reducedMotion) {
      draw.value = 1;
      fill.value = 1;
      title.value = 1;
      luck.value = 1;
      buttons.value = 1;
      setShownPoints(points);
    } else {
      const ease = Easing.out(Easing.cubic);
      draw.value = withTiming(1, { duration: 600, easing: Easing.inOut(Easing.quad) });
      fill.value = withDelay(600, withTiming(1, { duration: 200, easing: ease }));
      title.value = withDelay(COUNT_START_MS, withTiming(1, { duration: 300, easing: ease }));
      luck.value = withDelay(LUCK_MS, withTiming(1, { duration: 300, easing: ease }));
      buttons.value = withDelay(BUTTONS_MS, withTiming(1, { duration: 300, easing: ease }));
      // Count the points up, easing out so the last numbers land slowly.
      timers.push(
        setTimeout(() => {
          const start = Date.now();
          const tick = () => {
            const t = Math.min(1, (Date.now() - start) / COUNT_MS);
            setShownPoints(Math.round(points * (1 - Math.pow(1 - t, 3))));
            if (t < 1) frame = requestAnimationFrame(tick);
          };
          frame = requestAnimationFrame(tick);
        }, COUNT_START_MS)
      );
    }

    return () => {
      timers.forEach(clearTimeout);
      cancelAnimationFrame(frame);
    };
  }, [reducedMotion, points, draw, fill, title, luck, buttons]);

  // Each line fades in and rises a few points into place.
  const titleStyle = useAnimatedStyle(() => ({
    opacity: title.value,
    transform: [{ translateY: (1 - title.value) * 8 }],
  }));
  const luckStyle = useAnimatedStyle(() => ({
    opacity: luck.value,
    transform: [{ translateY: (1 - luck.value) * 8 }],
  }));
  const buttonsStyle = useAnimatedStyle(() => ({
    opacity: buttons.value,
    transform: [{ translateY: (1 - buttons.value) * 8 }],
  }));

  return (
    <View style={[styles.screen, { paddingTop: insets.top, paddingBottom: insets.bottom + spacing.xl }]}>
      <View style={styles.glow} pointerEvents="none" />
      <View style={styles.center}>
        <GoldCrown width={CROWN_WIDTH} draw={draw} fill={fill} />
        <Animated.View style={[styles.titleBlock, titleStyle]}>
          <Text style={styles.kicker} allowFontScaling={false}>
            WINNER · CYCLE {wonCycle}
          </Text>
          <Text style={styles.points} maxFontSizeMultiplier={1.2}>
            {shownPoints.toLocaleString('en-US')}
            <Text style={styles.pointsUnit}> pts</Text>
          </Text>
        </Animated.View>
        <Animated.View style={luckStyle}>
          <Text style={styles.luck}>Good luck in Cycle {wonCycle + 1}.</Text>
        </Animated.View>
      </View>
      <Animated.View style={[styles.buttons, buttonsStyle]}>
        <PrimaryButton label="Choose your border" onPress={onChooseBorder} variant="glass" tint={GOLD} />
        <PressableOpacity onPress={onClose} hitSlop={8} accessibilityRole="button" style={styles.later}>
          <Text style={styles.laterText}>Later</Text>
        </PressableOpacity>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: 'rgba(8, 8, 7, 0.94)',
    paddingHorizontal: spacing.xl,
  },
  // A soft gold light behind the crown, like a spotlight on a stage.
  glow: {
    ...StyleSheet.absoluteFillObject,
    experimental_backgroundImage:
      'radial-gradient(circle at 50% 38%, rgba(179, 148, 79, 0.30) 0%, rgba(179, 148, 79, 0.08) 35%, rgba(179, 148, 79, 0) 60%)',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleBlock: {
    alignItems: 'center',
    marginTop: spacing.xl,
  },
  kicker: {
    ...fonts.mono,
    fontSize: 11,
    letterSpacing: 2.5,
    color: GOLD_LIGHT,
  },
  points: {
    ...fonts.light,
    fontSize: 54,
    letterSpacing: -2,
    color: darkColors.textPrimary,
    marginTop: spacing.xs,
  },
  pointsUnit: {
    ...fonts.primary,
    fontSize: 15,
    letterSpacing: 0,
    color: darkColors.textMuted,
  },
  luck: {
    ...fonts.primary,
    fontSize: 15,
    color: darkColors.textMuted,
    marginTop: spacing.md,
  },
  buttons: {
    alignItems: 'stretch',
    gap: spacing.sm,
  },
  later: {
    alignSelf: 'center',
    paddingVertical: spacing.md,
  },
  laterText: {
    ...fonts.primary,
    fontSize: 15,
    color: darkColors.textMuted,
  },
});
