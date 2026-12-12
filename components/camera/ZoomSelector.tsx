import { GlassView } from 'expo-glass-effect';
import { useEffect } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type TextStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
  type AnimatedStyle,
  type SharedValue,
} from 'react-native-reanimated';

import { motionReduceMotion } from '../../constants/motion';
import { fonts } from '../../constants/theme';
import { formatZoom } from '../../lib/cameraMath';
import { LIQUID_GLASS_AVAILABLE, useGlassAppear } from '../GlassSurface';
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
  glassActive = true,
  contentStyle,
}: {
  lenses: number[];
  activeLens: number;
  activeLabel: string;
  onSelect: (lens: number) => void;
  rotation: SharedValue<number>;
  // False while the pill is hidden (reviewing a shot): Apple's glass then
  // dissolves out with its own animation, and forms back in after.
  glassActive?: boolean;
  // An animated style (an opacity) for the labels and the bead, so they
  // fade with the review while the glass itself dissolves natively. The
  // pill itself must never fade: that would switch Apple's glass off.
  contentStyle?: StyleProp<AnimatedStyle<TextStyle>>;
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
  // On from the first frame; dissolves out and forms in natively.
  const glass = useGlassAppear(glassActive, 0, 'regular', true);
  const buttons = (
    <>
      <Animated.View style={[styles.bead, bead, contentStyle]} />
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
            <Animated.Text style={[styles.text, active && styles.textActive, upright, contentStyle]}>
              {active ? `${activeLabel}×` : formatZoom(l)}
            </Animated.Text>
          </Pressable>
        );
      })}
    </>
  );

  // Apple's Liquid Glass where the phone supports it (iOS 26 and later),
  // so the photo behind the pill is blurred and bent at its edges. Always
  // dark, like the rest of the camera. Otherwise the drawn glass.
  if (LIQUID_GLASS_AVAILABLE) {
    return (
      <GlassView glassEffectStyle={glass.style} colorScheme="dark" style={[styles.capsule, styles.liquid]}>
        {buttons}
      </GlassView>
    );
  }
  return <View style={[GLASS, styles.capsule]}>{buttons}</View>;
}

const styles = StyleSheet.create({
  capsule: {
    flexDirection: 'row',
    gap: ZOOM_GAP,
    padding: 4,
    borderRadius: (ZOOM_BTN + 8) / 2,
  },
  liquid: { borderCurve: 'continuous' },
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
