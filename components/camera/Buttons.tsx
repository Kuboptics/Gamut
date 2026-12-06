import { Ionicons } from '@expo/vector-icons';
import { useEffect, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, type SharedValue } from 'react-native-reanimated';

import { fonts } from '../../constants/theme';
import { C, GLASS, LIQUID, PRESS_IN, SETTLE } from './cameraStyle';

// Turns something so it stays upright when the phone is held sideways.
// `rotation` is in degrees, from the camera (see app/camera.tsx).
export function useUpright(rotation?: SharedValue<number>) {
  return useAnimatedStyle(() => ({ transform: [{ rotate: `${rotation?.value ?? 0}deg` }] }));
}

// A button that squishes down on touch and springs back with a little
// bounce when released.
export function SpringPress({
  onPress,
  style,
  children,
  accessibilityLabel,
  selected,
  pressedScale = 0.86,
}: {
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
  accessibilityLabel: string;
  selected?: boolean;
  // How far it squishes. Wide buttons squish less, or it looks like a lot.
  pressedScale?: number;
}) {
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => (scale.value = withSpring(pressedScale, PRESS_IN))}
      onPressOut={() => (scale.value = withSpring(1, LIQUID))}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={selected === undefined ? undefined : { selected }}
    >
      <Animated.View style={[style, animated]}>{children}</Animated.View>
    </Pressable>
  );
}

// A round glass button. With `on`, a warm off-white fill grows in like a
// drop of liquid and the icon crossfades from light to dark. The icon
// turns with the phone when given a `rotation`.
export function GlassIconButton({
  on = false,
  onPress,
  icon,
  label,
  iconSize = 18,
  rotation,
}: {
  on?: boolean;
  onPress: () => void;
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  iconSize?: number;
  rotation?: SharedValue<number>;
}) {
  const t = useSharedValue(on ? 1 : 0);
  useEffect(() => {
    // Bounce in, settle out with no bounce (a spring dipping below zero
    // left thin edges of the circle behind on iOS).
    t.value = withSpring(on ? 1 : 0, on ? LIQUID : SETTLE);
  }, [on, t]);
  // Below 2% the fill is hidden outright, never drawn at a near-zero size.
  const fill = useAnimatedStyle(() => {
    const v = Math.min(1, t.value);
    return v < 0.02 ? { opacity: 0, transform: [{ scale: 0.02 }] } : { opacity: v, transform: [{ scale: v }] };
  });
  const lightIcon = useAnimatedStyle(() => ({ opacity: 1 - Math.max(0, Math.min(1, t.value)) }));
  const darkIcon = useAnimatedStyle(() => ({ opacity: Math.max(0, Math.min(1, t.value)) }));
  const upright = useUpright(rotation);
  return (
    <SpringPress onPress={onPress} style={[GLASS, styles.glassBtn]} accessibilityLabel={label} selected={on}>
      <Animated.View style={[styles.glassBtnFill, fill]} />
      <Animated.View style={[styles.iconLayer, upright]}>
        <Animated.View style={[styles.iconLayer, lightIcon]}>
          <Ionicons name={icon} size={iconSize} color={C.textPrimary} />
        </Animated.View>
        <Animated.View style={[styles.iconLayer, darkIcon]}>
          <Ionicons name={icon} size={iconSize} color={C.background} />
        </Animated.View>
      </Animated.View>
    </SpringPress>
  );
}

// One choice in the flash menu. The selected one is filled.
export function FlashOption({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <SpringPress
      onPress={onPress}
      style={[styles.flashOption, selected && styles.flashOptionOn]}
      accessibilityLabel={`Flash ${label.toLowerCase()}`}
      selected={selected}
    >
      <Text style={[styles.flashOptionText, selected && { color: C.background }]}>{label}</Text>
    </SpringPress>
  );
}

const styles = StyleSheet.create({
  glassBtn: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  glassBtnFill: { ...StyleSheet.absoluteFillObject, borderRadius: 19, backgroundColor: C.textPrimary },
  iconLayer: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  flashOption: { paddingHorizontal: 12, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  flashOptionOn: { backgroundColor: C.textPrimary },
  flashOptionText: { ...fonts.mono, fontSize: 11, letterSpacing: 1, color: C.textPrimary },
});
