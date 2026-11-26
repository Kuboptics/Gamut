import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { motionEasing } from '../constants/motion';
import { useTheme } from '../context/ThemeContext';
import { useReducedMotion } from '../hooks/useReducedMotion';

type FocusBracketsProps = {
  // How far outside the framed element the corners sit once locked.
  inset?: number;
  // Length of each corner's two arms.
  size?: number;
  // Corner color. Defaults to the muted text color.
  color?: string;
  // Wait before locking on, so several brackets on one screen can lock
  // in sequence.
  delay?: number;
};

// How far further out the corners start before they slide in and lock,
// like a camera's autofocus box hunting and then settling.
const START_SPREAD = 10;
const LOCK_DURATION = 420;
const STROKE = 1.5;

// Four thin autofocus corners around their parent. Place it as the last
// child of a View that has `position: 'relative'` (the default) and no
// overflow clipping: it fills the parent and draws its corners just
// outside its edges. Never receives touches. With Reduce Motion on, the
// corners simply appear in place.
export function FocusBrackets({ inset = 8, size = 14, color, delay = 0 }: FocusBracketsProps) {
  const { colors } = useTheme();
  const reducedMotion = useReducedMotion();
  const progress = useSharedValue(reducedMotion ? 1 : 0);
  const stroke = color ?? colors.textMuted;

  useEffect(() => {
    if (reducedMotion) {
      progress.value = 1;
      return;
    }
    progress.value = withDelay(delay, withTiming(1, { duration: LOCK_DURATION, easing: motionEasing }));
  }, [delay, progress, reducedMotion]);

  // The whole frame starts START_SPREAD further out on every side and
  // transparent, then closes in to `inset` as it fades up.
  const frameStyle = useAnimatedStyle(() => {
    const spread = inset + START_SPREAD * (1 - progress.value);
    return {
      top: -spread,
      left: -spread,
      right: -spread,
      bottom: -spread,
      opacity: progress.value,
    };
  });

  const arm = { width: size, height: size, borderColor: stroke };

  return (
    <Animated.View style={[styles.frame, frameStyle]} pointerEvents="none" accessibilityElementsHidden>
      <View style={[styles.corner, arm, styles.topLeft]} />
      <View style={[styles.corner, arm, styles.topRight]} />
      <View style={[styles.corner, arm, styles.bottomLeft]} />
      <View style={[styles.corner, arm, styles.bottomRight]} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  frame: {
    position: 'absolute',
  },
  corner: {
    position: 'absolute',
  },
  topLeft: { top: 0, left: 0, borderTopWidth: STROKE, borderLeftWidth: STROKE },
  topRight: { top: 0, right: 0, borderTopWidth: STROKE, borderRightWidth: STROKE },
  bottomLeft: { bottom: 0, left: 0, borderBottomWidth: STROKE, borderLeftWidth: STROKE },
  bottomRight: { bottom: 0, right: 0, borderBottomWidth: STROKE, borderRightWidth: STROKE },
});
