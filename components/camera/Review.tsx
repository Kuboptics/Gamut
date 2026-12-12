import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { type AnimatedStyle } from 'react-native-reanimated';

import { fonts } from '../../constants/theme';
import { CameraGlass, FALLBACK_GLASS, SpringPress } from './Buttons';
import { C } from './cameraStyle';


// The two halves of the review that follows the shutter. Both fade and
// rise in together (the screen passes the same animated style to each).

// Today's color, where the zoom and the dial were: a small pane of the
// color, the same tall 3:4 shape as the frames, with its name and hex
// beside it, the way the Add a photo screen labels its color plate. One
// last look at the color next to the frozen shot before Keep.
export function ReviewColorCard({
  colorName,
  hex,
  visible,
  style,
}: {
  colorName: string;
  hex: string;
  visible: boolean;
  style: StyleProp<ViewStyle>;
}) {
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.card, style]}
      accessible={visible}
      accessibilityLabel={`Today's color: ${colorName}, ${hex}`}
    >
      <View style={[styles.swatch, { backgroundColor: hex }]} />
      <View style={styles.text}>
        <Text style={styles.name} numberOfLines={1}>
          {colorName}
        </Text>
        <Text style={styles.hex}>{hex.toUpperCase()}</Text>
      </View>
    </Animated.View>
  );
}

// Retake and Keep, two equal pills sitting exactly where the shutter row
// was, so nothing else on screen moves when they swap. Keep is the warm
// off-white of the shutter: the one clear way forward.
export function ReviewButtons({
  visible,
  style,
  onRetake,
  onKeep,
  contentStyle,
  touchable = true,
}: {
  visible: boolean;
  // False while the photo is still being processed: the buttons already
  // show (so the shot clearly happened) but don't respond yet.
  touchable?: boolean;
  style: StyleProp<ViewStyle>;
  onRetake: () => void;
  onKeep: () => void;
  // With Apple's Liquid Glass: an animated style (an opacity) for Retake's
  // label and for Keep. Then `style` only moves the row, and Retake's
  // glass forms in and dissolves out natively, because fading the row
  // would switch the glass off.
  contentStyle?: StyleProp<AnimatedStyle<ViewStyle>>;
}) {
  return (
    <Animated.View pointerEvents={visible && touchable ? 'box-none' : 'none'} style={[styles.row, style]}>
      <View style={styles.slot}>
        <SpringPress onPress={onRetake} style={[FALLBACK_GLASS, styles.button]} accessibilityLabel="Retake" pressedScale={0.95}>
          <CameraGlass radius={28} active={visible} />
          <Animated.Text style={[styles.retakeText, contentStyle]}>Retake</Animated.Text>
        </SpringPress>
      </View>
      <Animated.View style={[styles.slot, contentStyle]}>
        <SpringPress onPress={onKeep} style={[styles.button, styles.keep]} accessibilityLabel="Keep" pressedScale={0.95}>
          <Text style={styles.keepText}>Keep</Text>
        </SpringPress>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
  },
  swatch: {
    width: 42,
    height: 56,
    borderRadius: 8,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  text: { gap: 4, maxWidth: 220 },
  name: { ...fonts.primary, fontSize: 24, lineHeight: 30, letterSpacing: -0.3, color: C.textPrimary },
  hex: { ...fonts.mono, fontSize: 12, letterSpacing: 1, color: C.textMuted },
  row: {
    ...StyleSheet.absoluteFillObject,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 24,
  },
  // Each pill gets an equal half (SpringPress wraps it in a Pressable,
  // so the width is set here rather than on the pill itself).
  slot: { flex: 1 },
  button: { height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  keep: { backgroundColor: C.textPrimary, borderCurve: 'continuous' },
  retakeText: { ...fonts.primaryMedium, fontSize: 17, color: C.textPrimary },
  keepText: { ...fonts.primaryMedium, fontSize: 17, color: C.background },
});
