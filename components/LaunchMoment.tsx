import { useEffect } from 'react';
import { Image, StyleSheet } from 'react-native';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';

// Must match the launch screen in app.json (expo-splash-screen's
// imageWidth), so the first frame here is identical to it and the
// handover is invisible. The image includes room for the ring's soft
// shadow; the ring itself is about 103 points wide.
const RING_SIZE = 122;
const GLOW_BASE = 140;

type LaunchMomentProps = {
  // The launch screen's background for the current appearance.
  background: string;
  // Today's color, for the glow.
  hex: string;
  reducedMotion: boolean;
  onDone: () => void;
};

// The short moment between the launch screen and the app. It starts as
// an exact copy of the launch screen (the color ring on the plain
// background), then the ring turns slightly and dissolves while a glow of
// today's color spreads out from the centre, and the cover fades to show
// the app. About 0.7 s, with nothing to wait on: the app is already
// loaded underneath. With Reduce Motion on it is a plain quick fade.
export function LaunchMoment({ background, hex, reducedMotion, onDone }: LaunchMomentProps) {
  const cover = useSharedValue(1);
  const ring = useSharedValue(0);
  const glow = useSharedValue(0);

  useEffect(() => {
    const ease = Easing.bezier(0.22, 1, 0.36, 1);
    if (reducedMotion) {
      cover.value = withTiming(0, { duration: 200 }, (finished) => {
        if (finished) runOnJS(onDone)();
      });
      return;
    }
    ring.value = withTiming(1, { duration: 520, easing: ease });
    glow.value = withTiming(1, { duration: 760, easing: Easing.out(Easing.quad) });
    cover.value = withDelay(
      240,
      withTiming(0, { duration: 460, easing: ease }, (finished) => {
        if (finished) runOnJS(onDone)();
      })
    );
    // Runs once, at launch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const coverStyle = useAnimatedStyle(() => ({ opacity: cover.value }));
  const ringStyle = useAnimatedStyle(() => ({
    opacity: 1 - Math.max(0, (ring.value - 0.25) / 0.75),
    // A small turn and a gentle step back: enough to feel like motion,
    // small enough that the light baked into the glass rim stays believable.
    transform: [{ rotate: `${ring.value * 18}deg` }, { scale: 1 - ring.value * 0.08 }],
  }));
  const glowStyle = useAnimatedStyle(() => ({
    // Rises quickly, then fades as it spreads.
    opacity: glow.value < 0.3 ? (glow.value / 0.3) * 0.6 : 0.6 * (1 - (glow.value - 0.3) / 0.7),
    transform: [{ scale: 0.7 + glow.value * 5.5 }],
  }));

  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.center, { backgroundColor: background }, coverStyle]} pointerEvents="none">
      <Animated.View style={[styles.glow, glowStyle]}>
        <Svg width={GLOW_BASE} height={GLOW_BASE}>
          <Defs>
            <RadialGradient id="launchGlow" cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor={hex} stopOpacity={1} />
              <Stop offset="0.55" stopColor={hex} stopOpacity={0.35} />
              <Stop offset="1" stopColor={hex} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx={GLOW_BASE / 2} cy={GLOW_BASE / 2} r={GLOW_BASE / 2} fill="url(#launchGlow)" />
        </Svg>
      </Animated.View>
      <Animated.View style={ringStyle}>
        <Image source={require('../assets/images/splash-ring.png')} style={styles.ring} />
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  center: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  glow: {
    position: 'absolute',
    width: GLOW_BASE,
    height: GLOW_BASE,
  },
  ring: {
    width: RING_SIZE,
    height: RING_SIZE,
  },
});
