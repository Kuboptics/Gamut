import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';

import { motionReduceMotion } from '../../constants/motion';
import { fonts } from '../../constants/theme';
import { formatZoom } from '../../lib/cameraMath';
import { useUpright } from './Buttons';
import { ACTIVE, C, GLASS, SETTLE, ZOOM_BTN, ZOOM_GAP } from './cameraStyle';

// The zoom buttons, one per real lens of the phone, in one glass capsule.
// A soft light "bead" slides under the active one and gives a small pop
// when it lands. The active button shows its value with "×" (the live
// value while pinching); the labels turn with the phone.
export function ZoomSelector({
  lenses,
  activeLens,
  activeLabel,
  onSelect,
  rotation,
}: {
  lenses: number[];
  activeLens: number;
  activeLabel: string;
  onSelect: (lens: number) => void;
  rotation: SharedValue<number>;
}) {
  const index = Math.max(0, lenses.indexOf(activeLens));
  const x = useSharedValue(index * (ZOOM_BTN + ZOOM_GAP));
  const pop = useSharedValue(1);
  useEffect(() => {
    x.value = withSpring(index * (ZOOM_BTN + ZOOM_GAP), SETTLE);
    pop.value = withSequence(withTiming(1.12, { duration: 90, reduceMotion: motionReduceMotion }), withSpring(1, SETTLE));
  }, [index, x, pop]);
  // The bead holds no text, so scaling it never blurs anything.
  const bead = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { scale: pop.value }] }));
  const upright = useUpright(rotation);
  return (
    <View style={[GLASS, styles.capsule]}>
      <Animated.View style={[styles.bead, bead]} />
      {lenses.map((l) => {
        const active = l === activeLens;
        return (
          <Pressable
            key={l}
            onPress={() => onSelect(l)}
            hitSlop={4}
            style={styles.button}
            accessibilityRole="button"
            accessibilityLabel={`Zoom ${l}x`}
            accessibilityState={{ selected: active }}
          >
            <Animated.Text style={[styles.text, active && styles.textActive, upright]}>
              {active ? `${activeLabel}×` : formatZoom(l)}
            </Animated.Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  capsule: {
    flexDirection: 'row',
    gap: ZOOM_GAP,
    padding: 4,
    borderRadius: (ZOOM_BTN + 8) / 2,
  },
  bead: {
    position: 'absolute',
    left: 4,
    top: 4,
    width: ZOOM_BTN,
    height: ZOOM_BTN,
    borderRadius: ZOOM_BTN / 2,
    backgroundColor: 'rgba(242, 240, 232, 0.16)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.22)',
  },
  button: { width: ZOOM_BTN, height: ZOOM_BTN, alignItems: 'center', justifyContent: 'center' },
  text: { ...fonts.mono, fontSize: 11, color: C.textMuted },
  textActive: { fontSize: 12, color: ACTIVE },
});
