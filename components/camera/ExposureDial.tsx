import * as Haptics from 'expo-haptics';
import { useMemo } from 'react';
import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  runOnJS,
  useAnimatedProps,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withDecay,
  withSpring,
  type SharedValue,
} from 'react-native-reanimated';

import { motionReduceMotion } from '../../constants/motion';
import { fonts } from '../../constants/theme';
import { evToRaw, formatEv, rawToEv } from '../../lib/cameraMath';
import { ACTIVE, C, PX_PER_EV, SETTLE } from './cameraStyle';

// A read-only text box whose text the animation thread sets directly, so
// the "EV +0.3" reading updates without React redrawing anything.
const AnimatedTextInput = Animated.createAnimatedComponent(TextInput);

function evHaptic(step: number) {
  // A firm click when it lands on 0, light ticks every 0.5.
  if (step === 0) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  else if (step % 5 === 0) Haptics.selectionAsync();
}

// The brightness dial.
//
// `evRaw` is the dial's position (see rawToEv in lib/cameraMath.ts: there
// is a sticky zone around 0). The finger writes straight into it on the
// animation thread (react-native-gesture-handler), so dragging never
// waits for JavaScript. The screen listens to it to set the camera's
// exposure. `range` is what this phone's camera allows, in stops.
//
// It is drawn as a command wheel, like the dial on a camera seen from its
// edge: the top of a wheel of ticks turning under a fixed pointer, with
// the value big in the middle.
//
// Drag to turn it; a flick keeps it turning and slowing down on its own;
// past either end it resists like a rubber band; when let go it settles
// on the nearest 0.1, or clicks into 0. Double tap it to glide back to 0.
export function ExposureDial({
  evRaw,
  width,
  range,
}: {
  evRaw: SharedValue<number>;
  width: number;
  range: { min: number; max: number };
}) {
  // The dial's ends, in dial units.
  const rawMin = evToRaw(range.min);
  const rawMax = evToRaw(range.max);
  const dragStart = useSharedValue(0);

  // Snaps to the nearest 0.1 (or into the sticky 0) with no overshoot.
  function settleFrom(from: number) {
    'worklet';
    const ev = Math.round(rawToEv(Math.max(rawMin, Math.min(rawMax, from))) * 10) / 10;
    evRaw.value = withSpring(evToRaw(ev), SETTLE);
  }

  const pan = Gesture.Pan()
    .minDistance(2)
    .onBegin(() => {
      cancelAnimation(evRaw);
      dragStart.value = evRaw.value;
    })
    .onUpdate((e) => {
      // Dragging left slides the ruler left, which reads as brighter.
      let next = dragStart.value - e.translationX / PX_PER_EV;
      if (next > rawMax) next = rawMax + (next - rawMax) * 0.25;
      if (next < rawMin) next = rawMin + (next - rawMin) * 0.25;
      evRaw.value = next;
    })
    .onEnd((e) => {
      const velocity = -e.velocityX / PX_PER_EV;
      if (Math.abs(velocity) < 0.3 || evRaw.value > rawMax || evRaw.value < rawMin) {
        settleFrom(evRaw.value);
      } else {
        evRaw.value = withDecay(
          { velocity, deceleration: 0.994, clamp: [rawMin, rawMax], reduceMotion: motionReduceMotion },
          (done) => {
            if (done) settleFrom(evRaw.value);
          },
        );
      }
    });

  const doubleTap = Gesture.Tap()
    .numberOfTaps(2)
    .onEnd(() => {
      cancelAnimation(evRaw);
      evRaw.value = withSpring(0, SETTLE);
    });

  // Whichever starts first wins: a drag or a double tap.
  const gesture = Gesture.Race(pan, doubleTap);

  // Haptics: the only thing that crosses back to React, once per 0.1 step.
  useAnimatedReaction(
    () => Math.round(rawToEv(Math.max(rawMin, Math.min(rawMax, evRaw.value))) * 10),
    (cur, prev) => {
      if (prev !== null && cur !== prev) runOnJS(evHaptic)(cur);
    },
  );

  // The wheel turns the other way to the value, so the value under the
  // pointer is the one set. Past the ends it keeps following the finger
  // (the rubber band), like the ruler did.
  const wheelStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${-rawToEv(evRaw.value) * STEP_RAD}rad` }],
  }));
  const readoutProps = useAnimatedProps(() => {
    const ev = rawToEv(Math.max(rawMin, Math.min(rawMax, evRaw.value)));
    return { text: formatEv(ev, false), defaultValue: formatEv(ev, false) } as unknown as TextInputProps;
  });
  const readoutStyle = useAnimatedStyle(() => ({
    color: Math.abs(rawToEv(evRaw.value)) >= 0.05 ? C.textPrimary : C.textMuted,
  }));
  // The signal-red dot: on only while the dial sits at either end of
  // what this camera allows.
  const limitStyle = useAnimatedStyle(() => ({
    opacity: evRaw.value <= rawMin + 0.001 || evRaw.value >= rawMax - 0.001 ? 1 : 0,
  }));

  // The wheel's marks, built once for this phone's range: ticks every 0.1
  // (brighter every 0.5, the 0 mark in full off-white), a number every
  // stop, and outside the ticks a band of grey per stop, darkest at the
  // darkest end. Each mark sits at the top of the wheel and is turned
  // around the wheel's centre to its place.
  const marks = useMemo(() => {
    const list = [];
    const first = Math.ceil(range.min * 10);
    const last = Math.floor(range.max * 10);
    const stops = Math.max(1, Math.round(range.max) - Math.round(range.min));
    for (let i = first; i <= last; i++) {
      const turn = `${(i / 10) * STEP_RAD}rad`;
      const half = i % 5 === 0;
      const h = i === 0 ? 14 : half ? 10 : 5;
      list.push(
        <View
          key={`t${i}`}
          style={[
            styles.tick,
            {
              height: h,
              backgroundColor: i === 0 ? C.textPrimary : half ? C.textMuted : 'rgba(185, 181, 170, 0.35)',
              transformOrigin: [0.5, RADIUS, 0],
              transform: [{ rotate: turn }],
            },
          ]}
        />,
      );
      // The band segment for this 0.1, leaving a small gap where one
      // stop's grey meets the next (halfway between two whole stops).
      if (Math.abs(i % 10) !== 5) {
        const stop = Math.round(i / 10);
        const shade = (stop - Math.round(range.min)) / stops;
        list.push(
          <View
            key={`b${i}`}
            style={[
              styles.band,
              {
                backgroundColor: bandGrey(shade),
                transformOrigin: [BAND_SEG / 2, RADIUS + BAND_OUT, 0],
                transform: [{ rotate: turn }],
              },
            ]}
          />,
        );
      }
      if (i % 10 === 0) {
        list.push(
          <Text
            key={`l${i}`}
            style={[styles.number, { transformOrigin: [NUMBER_W / 2, RADIUS - NUMBER_IN, 0], transform: [{ rotate: turn }] }]}
          >
            {i === 0 ? '0' : i > 0 ? `+${i / 10}` : `−${-i / 10}`}
          </Text>,
        );
      }
    }
    return list;
  }, [range.min, range.max]);

  return (
    <GestureDetector gesture={gesture}>
      <View style={styles.window}>
        <Animated.View style={[styles.wheel, { left: width / 2 - RADIUS }, wheelStyle]}>{marks}</Animated.View>
        {/* The sides fade into the background, like a wheel turning away
            out of sight. */}
        <View pointerEvents="none" style={[styles.fade, styles.fadeLeft]} />
        <View pointerEvents="none" style={[styles.fade, styles.fadeRight]} />
        {/* The fixed pointer at the top. */}
        <View pointerEvents="none" style={[styles.pointer, { left: width / 2 - 4 }]} />
        {/* The value, big, in the middle of the wheel. */}
        <View pointerEvents="none" style={styles.readout}>
          <AnimatedTextInput
            editable={false}
            pointerEvents="none"
            defaultValue={formatEv(0, false)}
            animatedProps={readoutProps}
            style={[styles.value, readoutStyle]}
          />
          <Text style={styles.unit}>EV</Text>
          <Animated.View style={[styles.limit, limitStyle]} />
        </View>
      </View>
    </GestureDetector>
  );
}

// The wheel: its radius, and how far it turns per stop (so one stop along
// its top edge is PX_PER_EV points, the same feel under the finger as the
// old ruler).
const RADIUS = 260;
const STEP_RAD = PX_PER_EV / RADIUS;
// Where the top of the wheel sits in the dial's window, leaving room above
// for the pointer and the grey bands.
const TOP = 22;
// The grey bands: how far outside the ticks, how thick, and each 0.1
// segment's length along the wheel.
const BAND_OUT = 7;
const BAND_SEG = (PX_PER_EV / 10) * 0.98;
// The stop numbers: how far in from the edge, and their box width.
const NUMBER_IN = 28;
const NUMBER_W = 30;
const WINDOW_H = 120;

// The grey for a stop, from near black at the darkest end (0) to the
// app's off-white at the brightest (1): one flat shade per stop.
function bandGrey(t: number) {
  const dark = [0x2b, 0x2b, 0x29];
  const light = [0xf2, 0xf0, 0xe8];
  const c = dark.map((d, k) => Math.round(d + (light[k] - d) * Math.max(0, Math.min(1, t))));
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
}

const styles = StyleSheet.create({
  window: { width: '100%', height: WINDOW_H, overflow: 'hidden' },
  wheel: { position: 'absolute', top: TOP, width: RADIUS * 2, height: RADIUS * 2 },
  tick: { position: 'absolute', left: RADIUS - 0.5, top: 0, width: 1 },
  band: { position: 'absolute', left: RADIUS - BAND_SEG / 2, top: -BAND_OUT, width: BAND_SEG, height: 3 },
  number: {
    position: 'absolute',
    left: RADIUS - NUMBER_W / 2,
    top: NUMBER_IN - 7,
    width: NUMBER_W,
    textAlign: 'center',
    ...fonts.mono,
    fontSize: 10,
    lineHeight: 14,
    color: C.textMuted,
  },
  fade: { position: 'absolute', top: 0, bottom: 0, width: 72 },
  fadeLeft: { left: 0, experimental_backgroundImage: `linear-gradient(to right, ${C.background}, transparent)` },
  fadeRight: { right: 0, experimental_backgroundImage: `linear-gradient(to left, ${C.background}, transparent)` },
  // A small triangle pointing down at the wheel.
  pointer: {
    position: 'absolute',
    top: 4,
    width: 0,
    height: 0,
    borderLeftWidth: 4,
    borderRightWidth: 4,
    borderTopWidth: 7,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderTopColor: ACTIVE,
  },
  readout: { position: 'absolute', left: 0, right: 0, top: TOP + 38, alignItems: 'center' },
  value: { ...fonts.mono, fontSize: 22, lineHeight: 28, color: C.textMuted, padding: 0, minWidth: 100, textAlign: 'center' },
  unit: { ...fonts.mono, fontSize: 10, lineHeight: 12, letterSpacing: 3, paddingLeft: 3, color: C.textMuted, marginTop: 2 },
  limit: { width: 5, height: 5, borderRadius: 2.5, backgroundColor: C.signal, marginTop: 6 },
});
