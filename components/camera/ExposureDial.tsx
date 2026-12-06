import * as Haptics from 'expo-haptics';
import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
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

// The brightness dial: a ruler that slides under a fixed marker.
//
// `evRaw` is the dial's position (see rawToEv in lib/cameraMath.ts: there
// is a sticky zone around 0). The finger writes straight into it on the
// animation thread (react-native-gesture-handler), so dragging never
// waits for JavaScript. The screen listens to it to set the camera's
// exposure. `range` is what this phone's camera allows, in stops.
//
// Drag to move it; a flick keeps it gliding and slowing down on its own;
// past either end it resists like a rubber band; when let go it settles
// on the nearest 0.1, or clicks into 0. Double tap the dial, or tap the
// reading, to glide back to 0.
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

  const rulerStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: -(rawToEv(evRaw.value) - range.min) * PX_PER_EV }],
  }));
  const readoutProps = useAnimatedProps(() => {
    const ev = rawToEv(Math.max(rawMin, Math.min(rawMax, evRaw.value)));
    return { text: formatEv(ev), defaultValue: formatEv(ev) } as unknown as TextInputProps;
  });
  const readoutStyle = useAnimatedStyle(() => ({
    color: Math.abs(rawToEv(evRaw.value)) >= 0.05 ? C.textPrimary : C.textMuted,
  }));

  // Ruler ticks, in the style of Gamut's TickRule: faint marks, brighter
  // every 0.5, the 0 mark in full off-white, numbers every 1. Built again
  // only if this phone's range changes.
  const ticks = useMemo(() => {
    const list = [];
    for (let i = Math.ceil(range.min * 10); i <= Math.floor(range.max * 10); i++) {
      const x = (i / 10 - range.min) * PX_PER_EV;
      const half = i % 5 === 0;
      list.push(
        <View
          key={i}
          style={[
            styles.tick,
            {
              left: x,
              height: i === 0 ? 14 : half ? 10 : 5,
              backgroundColor: i === 0 ? C.textPrimary : half ? C.textMuted : 'rgba(185, 181, 170, 0.35)',
            },
          ]}
        />,
      );
      if (i % 10 === 0) {
        list.push(
          <Text key={`l${i}`} style={[styles.tickLabel, { left: x - 12 }]}>
            {i === 0 ? '0' : i > 0 ? `+${i / 10}` : `−${-i / 10}`}
          </Text>,
        );
      }
    }
    return list;
  }, [range.min, range.max]);

  return (
    <View style={styles.area}>
      {/* Drag area: the ruler plus some room above and below it. */}
      <GestureDetector gesture={gesture}>
        <View style={styles.touch}>
          <View style={styles.window} pointerEvents="none">
            <Animated.View style={[styles.ruler, { left: width / 2 }, rulerStyle]}>{ticks}</Animated.View>
            <View style={[styles.marker, { left: width / 2 - 1 }]} />
          </View>
        </View>
      </GestureDetector>
      {/* Tapping the reading glides the dial back to 0. */}
      <Pressable
        onPress={() => {
          cancelAnimation(evRaw);
          evRaw.value = withSpring(0, SETTLE);
        }}
        hitSlop={12}
        accessibilityRole="button"
        accessibilityLabel="Reset brightness"
      >
        <AnimatedTextInput
          editable={false}
          pointerEvents="none"
          defaultValue={formatEv(0)}
          animatedProps={readoutProps}
          style={[styles.evText, readoutStyle]}
        />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  area: { alignItems: 'center' },
  touch: { width: '100%', paddingVertical: 8 },
  window: { width: '100%', height: 34, overflow: 'hidden' },
  ruler: { position: 'absolute', top: 0, height: 34 },
  tick: { position: 'absolute', bottom: 16, width: 1 },
  tickLabel: { position: 'absolute', bottom: 0, width: 24, textAlign: 'center', ...fonts.mono, fontSize: 10, color: C.textMuted },
  marker: { position: 'absolute', bottom: 14, width: 2, height: 20, backgroundColor: ACTIVE, borderRadius: 1 },
  evText: { ...fonts.mono, fontSize: 12, letterSpacing: 1, color: C.textMuted, marginTop: 4, padding: 0, minWidth: 90, textAlign: 'center' },
});
