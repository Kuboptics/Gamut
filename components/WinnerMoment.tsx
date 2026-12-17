import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { darkColors, fonts, spacing } from '../constants/theme';
import { useReducedMotion } from '../hooks/useReducedMotion';
import type { WinnerBorderId } from '../lib/winnerBorders';
import { BorderPickerPage } from './BorderPicker';
import { FpsMeter } from './FpsMeter';
import { PressableOpacity } from './PressableOpacity';
import { PrimaryButton } from './PrimaryButton';
import { LIQUID_GLASS_AVAILABLE } from './GlassSurface';
import { CROWN_GOLD, GoldCrown } from './WinnerBorder';

// The winner moment: shown once, over Today, to the player(s) who won the
// cycle that just ended (see
// docs/superpowers/specs/2026-12-17-cycle-winner-crown-design.md and
// section 1 of docs/mockups/crown-winner.html).
//
// The sequence, in seconds from opening:
//   0.0 to 1.0  the crown's outline draws itself
//   1.0 to 1.35 gold fills it in
//   1.25        burst: gold confetti flies up, a ring of light spreads,
//               the glow brightens, and a success haptic
//   1.4 to 2.8  light glints on the crown's three points, one by one
//   1.5 to 2.6  "WINNER · CYCLE N" appears and the points count up
//   2.9         "Show off your new border in Cycle N+1."
//   3.3         the two buttons (the glass button forms in with Apple's
//               own animation: fading glass would switch it off)
// "Choose your border" turns this same window into the border picker, so
// there is no flash back to the app in between. With Reduce Motion on,
// everything is simply there (no confetti), and the haptic still plays.
// The moment is always drawn dark, whatever the app's theme, like a stage.

const CROWN_WIDTH = 168;
const DRAW_MS = 1000;
const FILL_AT = 1000;
const BURST_AT = 1250;
const BURST_MS = 3400;
const GLINTS_AT = 1400;
const GLINTS_MS = 1400;
const COUNT_AT = 1500;
const COUNT_MS = 1100;
const LUCK_AT = 2900;
const BUTTONS_AT = 3300;

type WinnerMomentProps = {
  visible: boolean;
  // The cycle that was won.
  wonCycle: number;
  // Your points in that cycle.
  points: number;
  // The border you wear now (selected first in the picker).
  currentBorder: WinnerBorderId;
  // Your name and photo, for the picker's previews.
  name: string;
  url?: string;
  // Called when you pick a border in the picker.
  onSelect: (border: WinnerBorderId) => void;
  onClose: () => void;
};

export function WinnerMoment(props: WinnerMomentProps) {
  return (
    <Modal visible={props.visible} transparent animationType="fade" onRequestClose={props.onClose} statusBarTranslucent>
      {/* Mounted only while open, so the sequence starts fresh each time. */}
      {props.visible && <MomentWindow {...props} />}
    </Modal>
  );
}

function MomentWindow({ wonCycle, points, currentBorder, name, url, onSelect, onClose }: WinnerMomentProps) {
  const [page, setPage] = useState<'moment' | 'picker'>('moment');
  return (
    <View style={styles.window}>
      {page === 'moment' ? (
        <Animated.View style={StyleSheet.absoluteFill} exiting={FadeOut.duration(180)}>
          <MomentContent
            wonCycle={wonCycle}
            points={points}
            onChooseBorder={() => setPage('picker')}
            onClose={onClose}
          />
        </Animated.View>
      ) : (
        <Animated.View style={StyleSheet.absoluteFill} entering={FadeIn.duration(260)}>
          <BorderPickerPage
            current={currentBorder}
            wonCycle={wonCycle}
            name={name}
            url={url}
            onWear={onSelect}
            onClose={onClose}
          />
        </Animated.View>
      )}
    </View>
  );
}

function MomentContent({
  wonCycle,
  points,
  onChooseBorder,
  onClose,
}: {
  wonCycle: number;
  points: number;
  onChooseBorder: () => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const draw = useSharedValue(0);
  const fill = useSharedValue(0);
  const glints = useSharedValue(0);
  const burst = useSharedValue(0);
  const glow = useSharedValue(0);
  const title = useSharedValue(0);
  const luck = useSharedValue(0);
  const buttons = useSharedValue(0);
  // Apple's glass on "Choose your border" switches on when the buttons appear.
  const [buttonsReady, setButtonsReady] = useState(false);
  // For the development-only speed meter: which part is playing.
  const [phase, setPhase] = useState<'crown' | 'burst' | 'settled'>('crown');

  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    // The haptic lands with the burst, the moment the crown turns gold.
    timers.push(
      setTimeout(
        () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}),
        reducedMotion ? 0 : BURST_AT
      )
    );

    if (reducedMotion) {
      draw.value = 1;
      fill.value = 1;
      glow.value = 0.7;
      title.value = 1;
      luck.value = 1;
      buttons.value = 1;
      // Just after the window's own fade-in, which would switch the glass off.
      timers.push(setTimeout(() => setButtonsReady(true), 400));
    } else {
      const ease = Easing.out(Easing.cubic);
      draw.value = withTiming(1, { duration: DRAW_MS, easing: Easing.inOut(Easing.quad) });
      fill.value = withDelay(FILL_AT, withTiming(1, { duration: 350, easing: ease }));
      // The glow rises with the outline, flares at the burst, then settles.
      glow.value = withSequence(
        withTiming(0.45, { duration: DRAW_MS }),
        withDelay(BURST_AT - DRAW_MS, withTiming(1, { duration: 250 })),
        withTiming(0.7, { duration: 1200 })
      );
      burst.value = withDelay(BURST_AT, withTiming(1, { duration: BURST_MS, easing: Easing.linear }));
      glints.value = withDelay(GLINTS_AT, withTiming(1, { duration: GLINTS_MS, easing: Easing.linear }));
      title.value = withDelay(COUNT_AT, withTiming(1, { duration: 450, easing: ease }));
      luck.value = withDelay(LUCK_AT, withTiming(1, { duration: 450, easing: ease }));
      buttons.value = withDelay(BUTTONS_AT, withTiming(1, { duration: 450, easing: ease }));
      timers.push(setTimeout(() => setButtonsReady(true), BUTTONS_AT));
      timers.push(setTimeout(() => setPhase('burst'), BURST_AT));
      timers.push(setTimeout(() => setPhase('settled'), BURST_AT + BURST_MS));
    }

    return () => timers.forEach(clearTimeout);
  }, [reducedMotion, draw, fill, glints, burst, glow, title, luck, buttons]);

  // Each line fades in and rises a few points into place.
  const titleStyle = useAnimatedStyle(() => ({
    opacity: title.value,
    transform: [{ translateY: (1 - title.value) * 10 }],
  }));
  const luckStyle = useAnimatedStyle(() => ({
    opacity: luck.value,
    transform: [{ translateY: (1 - luck.value) * 10 }],
  }));
  // With Apple's glass, only the button's label and sheen fade (the
  // glass itself forms in); without it, the whole button fades.
  const buttonsMoveStyle = useAnimatedStyle(() => ({
    opacity: LIQUID_GLASS_AVAILABLE ? 1 : buttons.value,
    transform: [{ translateY: (1 - buttons.value) * 10 }],
  }));
  const buttonsFadeStyle = useAnimatedStyle(() => ({ opacity: buttons.value }));
  const glowStyle = useAnimatedStyle(() => ({ opacity: glow.value }));
  // A ring of light that spreads out from the crown at the burst.
  const ringStyle = useAnimatedStyle(() => {
    const t = Math.min(1, burst.value * 3); // the first third of the burst
    return {
      opacity: burst.value > 0 ? 0.8 * (1 - t) : 0,
      transform: [{ scale: 0.5 + 2.2 * (1 - Math.pow(1 - t, 3)) }],
    };
  });

  return (
    <View style={[styles.screen, { paddingTop: insets.top, paddingBottom: insets.bottom + spacing.xl }]}>
      <Animated.View style={[styles.glow, glowStyle]} pointerEvents="none" />
      <View style={styles.center}>
        <View style={styles.crownStage}>
          <Animated.View style={[styles.burstRing, ringStyle]} pointerEvents="none" />
          <GoldCrown width={CROWN_WIDTH} draw={draw} fill={fill} />
          {!reducedMotion && <CrownGlints progress={glints} />}
          {/* The confetti starts from the middle of the crown. */}
          <View style={styles.confettiOrigin} pointerEvents="none">
            {!reducedMotion && <Confetti burst={burst} />}
          </View>
        </View>
        <Animated.View style={[styles.titleBlock, titleStyle]}>
          <Text style={styles.kicker} allowFontScaling={false}>
            WINNER · CYCLE {wonCycle}
          </Text>
          <CountUp points={points} startAfterMs={reducedMotion ? 0 : COUNT_AT} instant={reducedMotion} />
        </Animated.View>
        <Animated.View style={luckStyle}>
          <Text style={styles.luck}>Show off your new border in Cycle {wonCycle + 1}.</Text>
        </Animated.View>
      </View>
      <Animated.View style={[styles.buttons, buttonsMoveStyle]}>
        <PrimaryButton
          label="Choose your border"
          onPress={onChooseBorder}
          variant="glass"
          tint={CROWN_GOLD.base}
          glassReady={buttonsReady}
          glassFormIn
          contentStyle={LIQUID_GLASS_AVAILABLE ? buttonsFadeStyle : undefined}
        />
        <Animated.View style={buttonsFadeStyle}>
          <PressableOpacity onPress={onClose} hitSlop={8} accessibilityRole="button" style={styles.later}>
            <Text style={styles.laterText}>Later</Text>
          </PressableOpacity>
        </Animated.View>
      </Animated.View>
      {/* Development builds only: frames per second, to check the burst. */}
      <FpsMeter phase={phase} />
    </View>
  );
}

// The points, counting up from 0 and easing out so the last numbers land
// slowly. Its own small component, so each new number redraws only this
// line and not the whole moment.
function CountUp({ points, startAfterMs, instant }: { points: number; startAfterMs: number; instant: boolean }) {
  const [shown, setShown] = useState(instant ? points : 0);
  useEffect(() => {
    if (instant) {
      setShown(points);
      return;
    }
    let frame = 0;
    const timer = setTimeout(() => {
      const start = Date.now();
      const tick = () => {
        const t = Math.min(1, (Date.now() - start) / COUNT_MS);
        setShown(Math.round(points * (1 - Math.pow(1 - t, 3))));
        if (t < 1) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    }, startAfterMs);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
    };
  }, [points, startAfterMs, instant]);
  return (
    <Text style={styles.points} maxFontSizeMultiplier={1.2}>
      {shown.toLocaleString('en-US')}
      <Text style={styles.pointsUnit}> pts</Text>
    </Text>
  );
}

// ---------- Glints ----------

// The crown's three points, as shares of its width and height (from the
// crown's outline in components/WinnerBorder.tsx), and when each one
// catches the light, as a share of the glints' time.
const CROWN_HEIGHT = (CROWN_WIDTH * 56) / 74;
const GLINTS = [
  { x: 37 / 74, y: 6 / 56, at: 0, size: 30 },
  { x: 70 / 74, y: 14 / 56, at: 0.3, size: 22 },
  { x: 4 / 74, y: 14 / 56, at: 0.55, size: 22 },
];

function CrownGlints({ progress }: { progress: SharedValue<number> }) {
  return (
    <View style={styles.glints} pointerEvents="none">
      {GLINTS.map((glint, index) => (
        <Glint key={index} progress={progress} {...glint} />
      ))}
    </View>
  );
}

// A four-point flash of light: two thin crossed beams that grow, turn a
// little and vanish. Plain views moved by the GPU, nothing redrawn.
function Glint({
  progress,
  x,
  y,
  at,
  size,
}: {
  progress: SharedValue<number>;
  x: number;
  y: number;
  at: number;
  size: number;
}) {
  const style = useAnimatedStyle(() => {
    // Each glint lives for 45% of the glints' time, starting at `at`.
    const t = (progress.value - at) / 0.45;
    if (t <= 0 || t >= 1) return { opacity: 0 };
    const pop = Math.sin(t * Math.PI);
    return { opacity: pop, transform: [{ scale: 0.2 + 0.8 * pop }, { rotate: `${t * 60}deg` }] };
  });
  return (
    <Animated.View
      style={[
        styles.glint,
        { width: size, height: size, left: x * CROWN_WIDTH - size / 2, top: y * CROWN_HEIGHT - size / 2 },
        style,
      ]}
    >
      <View style={[styles.beam, { width: size, height: 2, top: size / 2 - 1 }]} />
      <View style={[styles.beam, { width: 2, height: size, left: size / 2 - 1 }]} />
    </Animated.View>
  );
}

// ---------- Confetti ----------

// Gold, champagne and a little white: the win's colors, nothing else.
const CONFETTI_COLORS = [CROWN_GOLD.shine, CROWN_GOLD.light, CROWN_GOLD.base, CROWN_GOLD.deep, '#FFFFFF'];
// Kept modest, and every piece a plain view (no drawing inside), so the
// burst stays smooth.
const CONFETTI_COUNT = 24;
// Air drag (per second): how fast a piece loses its launch speed. High,
// like paper, so pieces shoot up, slow almost at once, then float.
const DRAG = 2.2;
const BURST_SECONDS = BURST_MS / 1000;

type Piece = {
  kind: 'strip' | 'dot' | 'diamond';
  color: string;
  size: number;
  // Launch speed in points per second (negative vy is upward), and the
  // slow speed it settles into falling at, like paper in air.
  vx: number;
  vy: number;
  fall: number;
  // Turns per second, and a gentle side-to-side flutter.
  spin: number;
  sway: number;
  swaySpeed: number;
  // A short delay, so the pieces don't all leave at the same instant.
  delay: number;
};

function makePieces(): Piece[] {
  const random = (min: number, max: number) => min + Math.random() * (max - min);
  return Array.from({ length: CONFETTI_COUNT }, (_, index) => {
    const kinds: Piece['kind'][] = ['strip', 'strip', 'dot', 'diamond'];
    return {
      kind: kinds[index % kinds.length],
      color: CONFETTI_COLORS[index % CONFETTI_COLORS.length],
      size: random(5, 9),
      vx: random(-340, 340),
      vy: random(-880, -520),
      fall: random(90, 150),
      spin: random(-0.8, 0.8),
      sway: random(8, 22),
      swaySpeed: random(3, 6),
      delay: random(0, 0.12),
    };
  });
}

function Confetti({ burst }: { burst: SharedValue<number> }) {
  // Random once per moment (the useState starter runs on the first draw only).
  const [pieces] = useState(makePieces);
  return (
    <>
      {pieces.map((piece, index) => (
        <ConfettiPiece key={index} piece={piece} burst={burst} />
      ))}
    </>
  );
}

function ConfettiPiece({ piece, burst }: { piece: Piece; burst: SharedValue<number> }) {
  const width = piece.kind === 'strip' ? piece.size * 0.55 : piece.size;
  const height = piece.kind === 'strip' ? piece.size * 1.4 : piece.size;
  const style = useAnimatedStyle(() => {
    const t = burst.value * BURST_SECONDS - piece.delay;
    if (burst.value <= 0 || t <= 0) return { opacity: 0 };
    // Paper in air: the launch speed fades away quickly (`slowed` goes 0
    // to 1), and the piece settles into a gentle fall while swaying side
    // to side. Nothing ever moves fast for long, so the eye can follow
    // every piece instead of seeing it jump between frames.
    const slowed = 1 - Math.exp(-DRAG * t);
    const x = (piece.vx * slowed) / DRAG + Math.sin(t * piece.swaySpeed) * piece.sway * slowed;
    const y = piece.fall * t + ((piece.vy - piece.fall) * slowed) / DRAG;
    const life = t / (BURST_SECONDS - piece.delay);
    return {
      opacity: life < 0.65 ? 1 : Math.max(0, 1 - (life - 0.65) / 0.35),
      transform: [
        { translateX: x - width / 2 },
        { translateY: y - height / 2 },
        // Diamonds are squares turned a quarter of the way.
        { rotate: `${piece.spin * t * 360 + (piece.kind === 'diamond' ? 45 : 0)}deg` },
        // Strips flip as they turn, like paper catching the light.
        { scaleY: piece.kind === 'strip' ? Math.cos(t * piece.swaySpeed * 1.3) : 1 },
      ],
    };
  });
  return (
    <Animated.View
      style={[
        styles.piece,
        { width, height },
        piece.kind === 'dot' && { borderRadius: width / 2 },
        { backgroundColor: piece.color },
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  window: {
    flex: 1,
  },
  screen: {
    flex: 1,
    // Fully opaque, so the phone never has to blend the app underneath
    // into every frame of the animation.
    backgroundColor: '#080807',
    paddingHorizontal: spacing.xl,
  },
  // A gold light behind the crown, like a spotlight on a stage.
  glow: {
    ...StyleSheet.absoluteFillObject,
    experimental_backgroundImage:
      'radial-gradient(circle at 50% 36%, rgba(221, 176, 74, 0.38) 0%, rgba(221, 176, 74, 0.12) 32%, rgba(221, 176, 74, 0) 58%)',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  crownStage: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  burstRing: {
    position: 'absolute',
    width: CROWN_WIDTH,
    height: CROWN_WIDTH,
    borderRadius: CROWN_WIDTH / 2,
    borderWidth: 1.5,
    borderColor: CROWN_GOLD.light,
  },
  glints: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: CROWN_WIDTH,
    height: CROWN_HEIGHT,
  },
  glint: {
    position: 'absolute',
  },
  // A beam of light: bright in the middle, fading to nothing at the ends.
  beam: {
    position: 'absolute',
    borderRadius: 1,
    experimental_backgroundImage:
      'radial-gradient(closest-side, rgba(255, 255, 255, 1) 0%, rgba(255, 243, 196, 0.6) 40%, rgba(255, 243, 196, 0) 100%)',
  },
  confettiOrigin: {
    position: 'absolute',
    left: '50%',
    top: '50%',
    width: 0,
    height: 0,
  },
  piece: {
    position: 'absolute',
    left: 0,
    top: 0,
  },
  titleBlock: {
    alignItems: 'center',
    marginTop: spacing.xl,
  },
  kicker: {
    ...fonts.mono,
    fontSize: 11,
    letterSpacing: 2.5,
    color: CROWN_GOLD.light,
  },
  points: {
    ...fonts.light,
    fontSize: 56,
    letterSpacing: -2,
    color: darkColors.textPrimary,
    marginTop: spacing.xs,
  },
  pointsUnit: {
    ...fonts.primary,
    fontSize: 15,
    letterSpacing: 0,
    color: darkColors.textMuted,
  },
  luck: {
    ...fonts.primary,
    fontSize: 15,
    color: darkColors.textMuted,
    marginTop: spacing.md,
  },
  buttons: {
    alignItems: 'stretch',
    gap: spacing.sm,
  },
  later: {
    alignSelf: 'center',
    paddingVertical: spacing.md,
  },
  laterText: {
    ...fonts.primary,
    fontSize: 15,
    color: darkColors.textMuted,
  },
});
