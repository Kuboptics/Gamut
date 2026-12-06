import { type RefObject } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import { fonts } from '../../constants/theme';
import { PHOTOS_PER_ROUND } from '../../context/RoundContext';
import { C, GLASS, VF_RADIUS } from './cameraStyle';

// The round's three frames as tiny glass panes, the same tall shape as
// Today's photo slots: taken ones show their photo, the one being shot
// is outlined. "01 / 03" in mono beside them, like Gamut's frame labels.
// When a kept shot lands (see FlyingShot), the current pane shows it and
// pops.
export function FrameProgress({
  slots,
  current,
  landedUri,
  pop,
  currentRef,
}: {
  slots: (string | null)[];
  current: number;
  // The kept photo once it has landed in the current pane, else null.
  landedUri: string | null;
  pop: SharedValue<number>;
  // Measured by the screen to know where the kept photo flies to.
  currentRef: RefObject<View | null>;
}) {
  const label = Number.isInteger(current) ? String(current + 1).padStart(2, '0') : '--';
  const popStyle = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));
  return (
    <View accessible accessibilityLabel={`Frame ${current + 1} of ${PHOTOS_PER_ROUND}`} style={styles.frames}>
      {Array.from({ length: PHOTOS_PER_ROUND }, (_, i) =>
        i === current ? (
          <Animated.View key={i} style={popStyle}>
            <View ref={currentRef} collapsable={false} style={[GLASS, styles.pane, styles.paneCurrent]}>
              {landedUri && <Image source={{ uri: landedUri }} style={StyleSheet.absoluteFill} />}
            </View>
          </Animated.View>
        ) : (
          <View key={i} style={[GLASS, styles.pane]}>
            {slots[i] && <Image source={{ uri: slots[i] }} style={StyleSheet.absoluteFill} />}
          </View>
        ),
      )}
      <Text style={styles.label}>
        {label} / {String(PHOTOS_PER_ROUND).padStart(2, '0')}
      </Text>
    </View>
  );
}

export type Rect = { x: number; y: number; w: number; h: number };

// The "kept shot lands in its frame" moment: a copy of the photo, exactly
// over the viewfinder, shrinks and flies into the current frame pane at
// the top. Both share the 3:4 shape, so one even scale does it.
// `p` runs from 0 (over the viewfinder) to 1 (in the pane).
export function FlyingShot({ from, to, p, uri }: { from: Rect; to: Rect; p: SharedValue<number>; uri: string }) {
  const dx = to.x + to.w / 2 - (from.x + from.w / 2);
  const dy = to.y + to.h / 2 - (from.y + from.h / 2);
  const endScale = to.w / from.w;
  const animated = useAnimatedStyle(() => ({
    // Corners tighten from the viewfinder's 12 to the pane's 3 as it shrinks.
    borderRadius: VF_RADIUS + (3 / endScale - VF_RADIUS) * p.value,
    transform: [{ translateX: dx * p.value }, { translateY: dy * p.value }, { scale: 1 + (endScale - 1) * p.value }],
  }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.flying, { left: from.x, top: from.y, width: from.w, height: from.h }, animated]}
    >
      <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  frames: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  // Tall like Today's photo slots, in miniature.
  pane: { width: 12, height: 16, borderRadius: 3 },
  paneCurrent: { borderWidth: 1, borderColor: C.textPrimary },
  label: { ...fonts.mono, fontSize: 11, letterSpacing: 1, color: C.textMuted, marginLeft: 6 },
  flying: {
    position: 'absolute',
    overflow: 'hidden',
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
});
