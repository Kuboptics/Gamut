import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import { motionReduceMotion } from '../../constants/motion';
import { fonts } from '../../constants/theme';
import { C, CORNER, DOT, FOCUS_BOX, LINE, MARK } from './cameraStyle';

// The camera's "instrument" shutter, shown between the press and the shot.
//
// At the press (`cover` goes 0 to 1):
// - the live picture fades fast to black, so the moving picture never
//   pretends to be the photo;
// - the four corners of the centre square glide out to the corners of the
//   viewfinder and become its frame (they start exactly where the centre
//   square's corners are, so it looks like those very corners moving);
// - today's color dot stays in the middle, and a readout comes in around
//   it: EXPOSING, and a timer counting while the iPhone saves the photo.
// When the photo is ready (`wipe` goes 0 to 1), a bright scan line sweeps
// down the viewfinder and wipes all of it away, uncovering the shot.
// On Retake (`returning` is 1 and `cover` goes back from 1 to 0), only the
// frame's corners show, over the live picture, and they glide back in to
// become the centre square again: the same path, the other way.
//
// Only opacity and sliding are animated, so it stays smooth even while the
// iPhone is busy saving the photo.

// The press: one motion for everything, quick to start and gently
// landing. The black is fully in by 85% of it (about 140 ms in).
export const EXPOSE_IN = { duration: 320, easing: Easing.out(Easing.cubic), reduceMotion: motionReduceMotion };
// The scan line's sweep onto the shot.
export const EXPOSE_WIPE = { duration: 340, easing: Easing.inOut(Easing.cubic), reduceMotion: motionReduceMotion };
// Going back to the live picture if the photo fails.
export const EXPOSE_OUT = { duration: 200, easing: Easing.out(Easing.cubic), reduceMotion: motionReduceMotion };
// Retake: the corners gliding back in to the centre square, landing gently.
export const EXPOSE_RETURN = { duration: 340, easing: Easing.inOut(Easing.cubic), reduceMotion: motionReduceMotion };

// How far in from the viewfinder's edges the frame's corners land.
const FRAME_INSET = 16;
// The readout's spacing around the dot, and its lines' heights.
const GAP = 16;
const LABEL_LINE = 12;
const TIMER_LINE = 30;

export function ExposeShutter({
  cover,
  wipe,
  returning,
  timing,
  width,
  height,
  hex,
  showDot,
}: {
  cover: SharedValue<number>;
  wipe: SharedValue<number>;
  // 1 while the corners glide back on Retake: no black, no readout.
  returning: SharedValue<number>;
  // True while the photo is being saved: the timer counts.
  timing: boolean;
  width: number;
  height: number;
  hex: string;
  showDot: boolean;
}) {
  // Not drawn at all while the live picture is showing.
  const shown = useAnimatedStyle(() => ({ opacity: cover.value > 0.001 && wipe.value < 0.999 ? 1 : 0 }));
  // The black, fully in by 85% of the press motion.
  const black = useAnimatedStyle(() => ({ opacity: returning.value ? 0 : Math.min(1, cover.value / 0.85) }));
  // The readout comes in once the black is nearly there.
  const readout = useAnimatedStyle(() => ({
    opacity: returning.value ? 0 : Math.max(0, Math.min(1, (cover.value - 0.55) / 0.35)),
  }));
  // The wipe: a window that slides down, keeping only what is still below
  // the scan line, while what is inside it is slid back up by the same
  // amount so it stays exactly in place and is simply cut away.
  const windowStyle = useAnimatedStyle(() => ({ transform: [{ translateY: wipe.value * height }] }), [height]);
  const holdStill = useAnimatedStyle(() => ({ transform: [{ translateY: -wipe.value * height }] }), [height]);
  const line = useAnimatedStyle(
    () => ({
      opacity: wipe.value > 0.001 && wipe.value < 0.999 ? 1 : 0,
      transform: [{ translateY: wipe.value * height }],
    }),
    [height],
  );

  // Where each corner starts (on the centre square) and lands (on the
  // frame), as the top-left point of its 18-point box.
  const boxLeft = width / 2 - FOCUS_BOX / 2;
  const boxTop = height / 2 - FOCUS_BOX / 2;
  const corners = [
    { h: 'left', v: 'top', from: [boxLeft, boxTop], to: [FRAME_INSET, FRAME_INSET] },
    { h: 'right', v: 'top', from: [boxLeft + FOCUS_BOX - CORNER, boxTop], to: [width - FRAME_INSET - CORNER, FRAME_INSET] },
    { h: 'left', v: 'bottom', from: [boxLeft, boxTop + FOCUS_BOX - CORNER], to: [FRAME_INSET, height - FRAME_INSET - CORNER] },
    {
      h: 'right',
      v: 'bottom',
      from: [boxLeft + FOCUS_BOX - CORNER, boxTop + FOCUS_BOX - CORNER],
      to: [width - FRAME_INSET - CORNER, height - FRAME_INSET - CORNER],
    },
  ] as const;

  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, shown]}>
      <Animated.View style={[styles.window, windowStyle]}>
        <Animated.View style={[StyleSheet.absoluteFill, holdStill]}>
          <Animated.View style={[styles.black, black]} />
          {corners.map((c) => (
            <Corner key={`${c.h}-${c.v}`} cover={cover} h={c.h} v={c.v} from={c.from} to={c.to} />
          ))}
          {/* Today's color dot, the same size and in the same place as the
              centre square's, so it simply stays while everything changes
              around it. */}
          {showDot && (
            <View
              style={[styles.dot, { left: width / 2 - DOT / 2, top: height / 2 - DOT / 2, backgroundColor: hex }]}
            />
          )}
          {/* The readout: EXPOSING above the dot, the timer below it. */}
          <Animated.View style={[StyleSheet.absoluteFill, readout]}>
            <Text style={[styles.label, { top: height / 2 - DOT / 2 - GAP - LABEL_LINE }]}>EXPOSING</Text>
            <Timer running={timing} top={height / 2 + DOT / 2 + GAP - 4} />
          </Animated.View>
        </Animated.View>
      </Animated.View>
      {/* The scan line, riding the wipe's edge. */}
      <Animated.View style={[styles.scan, line]} />
    </Animated.View>
  );
}

// One corner of the frame: an L of two hairlines, sliding from the centre
// square to the frame.
function Corner({
  cover,
  h,
  v,
  from,
  to,
}: {
  cover: SharedValue<number>;
  h: 'left' | 'right';
  v: 'top' | 'bottom';
  from: readonly [number, number];
  to: readonly [number, number];
}) {
  const style = useAnimatedStyle(() => ({
    transform: [
      { translateX: from[0] + (to[0] - from[0]) * cover.value },
      { translateY: from[1] + (to[1] - from[1]) * cover.value },
    ],
  }), [from[0], from[1], to[0], to[1]]);
  const edges: ViewStyle = {
    [h === 'left' ? 'borderLeftWidth' : 'borderRightWidth']: LINE,
    [v === 'top' ? 'borderTopWidth' : 'borderBottomWidth']: LINE,
  };
  return <Animated.View style={[styles.corner, edges, style]} />;
}

// Seconds since the press, counting while the photo is saved and stopping
// on the moment it is ready.
function Timer({ running, top }: { running: boolean; top: number }) {
  const [ms, setMs] = useState(0);
  const start = useRef(0);
  useEffect(() => {
    if (!running) return;
    start.current = Date.now();
    setMs(0);
    const id = setInterval(() => setMs(Date.now() - start.current), 40);
    return () => {
      clearInterval(id);
      setMs(Date.now() - start.current);
    };
  }, [running]);
  return <Text style={[styles.timer, { top }]}>{(ms / 1000).toFixed(2)}</Text>;
}

const styles = StyleSheet.create({
  // The part of the viewfinder still below the scan line.
  window: { ...StyleSheet.absoluteFillObject, overflow: 'hidden' },
  black: { ...StyleSheet.absoluteFillObject, backgroundColor: '#000000' },
  corner: { position: 'absolute', left: 0, top: 0, width: CORNER, height: CORNER, borderColor: MARK },
  label: {
    ...fonts.mono,
    position: 'absolute',
    left: 0,
    right: 0,
    textAlign: 'center',
    fontSize: 10,
    lineHeight: LABEL_LINE,
    // Wide spacing, nudged right by half a space so it still looks centred.
    letterSpacing: 3,
    paddingLeft: 3,
    color: C.textMuted,
  },
  dot: {
    position: 'absolute',
    width: DOT,
    height: DOT,
    borderRadius: DOT / 2,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(128,128,128,0.6)',
  },
  timer: {
    ...fonts.mono,
    position: 'absolute',
    left: 0,
    right: 0,
    textAlign: 'center',
    fontSize: 22,
    lineHeight: TIMER_LINE,
    color: C.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  scan: { position: 'absolute', left: 0, right: 0, top: -1, height: 1, backgroundColor: 'rgba(242, 240, 232, 0.85)' },
});
