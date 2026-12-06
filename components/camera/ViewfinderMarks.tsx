import { useEffect } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';

import { motionReduceMotion } from '../../constants/motion';
import { CORNER, DOT, FOCUS_BOX, FOCUS_YELLOW, LINE, LIQUID, LOCK_SPREAD, SETTLE } from './cameraStyle';

// What is drawn over the live picture: the fixed centre square with
// today's color dot, the thirds grid, and the tap-to-focus ring.

// One corner of the centre square. It starts a little further out and
// slides in to lock when the camera opens (`lock` goes 0 to 1).
function Corner({ lock, h, v }: { lock: SharedValue<number>; h: 'left' | 'right'; v: 'top' | 'bottom' }) {
  const dx = h === 'left' ? -1 : 1;
  const dy = v === 'top' ? -1 : 1;
  const animated = useAnimatedStyle(() => ({
    opacity: lock.value,
    transform: [{ translateX: dx * (1 - lock.value) * LOCK_SPREAD }, { translateY: dy * (1 - lock.value) * LOCK_SPREAD }],
  }));
  const edges: ViewStyle = {
    [h]: 0,
    [v]: 0,
    [h === 'left' ? 'borderLeftWidth' : 'borderRightWidth']: LINE,
    [v === 'top' ? 'borderTopWidth' : 'borderBottomWidth']: LINE,
  };
  return <Animated.View style={[styles.corner, edges, animated]} />;
}

// The centre square: four thin white corners that never move, and in the
// middle a small dot of today's color to hold up against the subject.
export function FocusSquare({
  lock,
  showDot,
  hex,
  left,
  top,
}: {
  lock: SharedValue<number>;
  showDot: boolean;
  hex: string;
  left: number;
  top: number;
}) {
  const dotScale = useSharedValue(showDot ? 1 : 0);
  useEffect(() => {
    dotScale.value = withSpring(showDot ? 1 : 0, showDot ? LIQUID : SETTLE);
  }, [showDot, dotScale]);
  // The dot waits for the corners to lock in, and is hidden outright
  // below 2% so it is never drawn at a near-zero size.
  const dotStyle = useAnimatedStyle(() => {
    const v = Math.min(1, dotScale.value) * lock.value;
    return v < 0.02 ? { opacity: 0, transform: [{ scale: 0.02 }] } : { opacity: v, transform: [{ scale: v }] };
  });
  return (
    <View pointerEvents="none" style={[styles.focusBox, { left, top }]}>
      <Corner lock={lock} h="left" v="top" />
      <Corner lock={lock} h="right" v="top" />
      <Corner lock={lock} h="left" v="bottom" />
      <Corner lock={lock} h="right" v="bottom" />
      <Animated.View style={[styles.dot, { backgroundColor: hex }, dotStyle]} />
    </View>
  );
}

// The framing grid: two vertical and two horizontal hairlines cutting the
// picture into thirds, faint like the marks on Gamut's rulers. Fades in
// and out with the grid button.
export function GridLines({ visible }: { visible: SharedValue<number> }) {
  const animated = useAnimatedStyle(() => ({ opacity: visible.value }));
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, animated]}>
      <View style={[styles.gridV, { left: '33.333%' }]} />
      <View style={[styles.gridV, { left: '66.666%' }]} />
      <View style={[styles.gridH, { top: '33.333%' }]} />
      <View style={[styles.gridH, { top: '66.666%' }]} />
    </Animated.View>
  );
}

// The small yellow ring that answers a tap: it drops in where you
// touched, then fades away (or stays while focus is locked). A new `id`
// replays it.
export function FocusRing({ x, y, id, locked }: { x: number; y: number; id: number; locked: boolean }) {
  const scale = useSharedValue(1);
  const opacity = useSharedValue(0);
  useEffect(() => {
    if (id === 0) return;
    scale.value = 1.5;
    scale.value = withSpring(1, LIQUID);
    opacity.value = 1;
    if (!locked) {
      opacity.value = withDelay(900, withTiming(0, { duration: 400, reduceMotion: motionReduceMotion }));
    }
  }, [id, locked, scale, opacity]);
  const animated = useAnimatedStyle(() => ({ opacity: opacity.value, transform: [{ scale: scale.value }] }));
  return <Animated.View pointerEvents="none" style={[styles.focusRing, { left: x - 26, top: y - 26 }, animated]} />;
}

const styles = StyleSheet.create({
  focusBox: { position: 'absolute', width: FOCUS_BOX, height: FOCUS_BOX },
  corner: { position: 'absolute', width: CORNER, height: CORNER, borderColor: 'rgba(242,240,232,0.9)' },
  dot: {
    position: 'absolute',
    left: FOCUS_BOX / 2 - DOT / 2,
    top: FOCUS_BOX / 2 - DOT / 2,
    width: DOT,
    height: DOT,
    borderRadius: DOT / 2,
    // A faint neutral hairline instead of a bright ring: a white edge made
    // the dot look lighter than it is. The closer the subject's color, the
    // more the dot seems to melt into it.
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(128,128,128,0.6)',
  },
  gridV: { position: 'absolute', top: 0, bottom: 0, width: StyleSheet.hairlineWidth, backgroundColor: 'rgba(242, 240, 232, 0.35)' },
  gridH: { position: 'absolute', left: 0, right: 0, height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(242, 240, 232, 0.35)' },
  focusRing: {
    position: 'absolute',
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: FOCUS_YELLOW,
  },
});
