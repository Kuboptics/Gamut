import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Polygon } from 'react-native-svg';

import { darkColors, fonts, spacing } from '../constants/theme';
import { useReducedMotion } from '../hooks/useReducedMotion';
import type { Badge } from '../lib/cycle';
import type { WinnerBorderId } from '../lib/winnerBorders';
import { BorderPickerPage } from './BorderPicker';
import { CountUpNumber } from './CountUpNumber';
import { FpsMeter } from './FpsMeter';
import { LIQUID_GLASS_AVAILABLE } from './GlassSurface';
import { hexagonPoints, Medal, medalShades } from './Medal';
import { PressableOpacity } from './PressableOpacity';
import { PrimaryButton } from './PrimaryButton';
import { CROWN_GOLD, GoldCrown } from './WinnerBorder';

// The cycle results moment: shown once, over Today, when a new cycle
// starts, to every player who earned a medal in the cycle that just ended,
// and to its winner(s). See the last section of
// docs/superpowers/specs/2026-12-17-cycle-winner-crown-design.md.
//
// Beat 1, the medal (when one was earned), in seconds:
//   0.0 to 0.8  the hexagon's outline draws itself in the medal's metal
//   0.8 to 1.1  the medal fills in; a small burst in its own metal, a
//               light haptic, glints on its corners
//   1.1 to 2.2  "GOLD MEDAL · CYCLE N" and the points counting up
//   then, for a player who didn't win: "Cycle N+1 starts now." and
//   Continue.
// Beat 2, the crown (winners), about 0.7 s after the count ends: the gold
// crown drops onto the top of the medal and lands with the big gold burst,
// a ring of light, the glow turning gold and the success haptic. The label
// becomes "WINNER · CYCLE N", then "Show off your new border in Cycle
// N+1." and Choose your border / Later. A winner without a medal gets the
// crown alone: its outline draws itself and fills with gold instead.
//
// Gold confetti is only for the crown, so winning feels bigger than any
// medal. "Choose your border" turns this same window into the picker. With
// Reduce Motion everything is simply there (no confetti), haptics kept.
// Always drawn dark, whatever the app's theme, like a stage.

export const MEDAL_NAMES: Record<Badge, string> = {
  bronze: 'Bronze',
  silver: 'Silver',
  gold: 'Gold',
  diamond: 'Diamond',
};

const MEDAL_SIZE = 132;
const CROWN_ALONE_WIDTH = 168; // the crown without a medal
const CROWN_ON_MEDAL_WIDTH = 116; // the crown sitting on a medal
// How far the crown's base sits below the medal's top point, so the
// point tucks in behind the crown.
const CROWN_OVERLAP = 14;
const COUNT_MS = 1100;
const MEDAL_BURST_MS = 2600;
const CROWN_BURST_MS = 3400;

// When each part happens, in ms from opening, for one of the three cases.
type Timeline = {
  medalDraw: number; // medal outline starts drawing
  medalBurst: number; // medal fills, its burst and glints
  count: number; // label appears and the points count up
  crown: number; // crown starts (drop or outline draw); -1 for none
  crownBurst: number; // the gold burst; -1 for none
  winnerLabel: number; // label turns to WINNER; -1 for none
  luck: number; // the closing line
  buttons: number;
};

function timelineFor(hasMedal: boolean, crowned: boolean): Timeline {
  if (hasMedal && !crowned) {
    return {
      medalDraw: 0,
      medalBurst: 950,
      count: 1100,
      crown: -1,
      crownBurst: -1,
      winnerLabel: -1,
      luck: 2400,
      buttons: 2750,
    };
  }
  if (hasMedal && crowned) {
    // The crown drops 0.7 s after the count ends, and lands 450 ms later.
    const drop = 1100 + COUNT_MS + 700;
    const land = drop + 450;
    return {
      medalDraw: 0,
      medalBurst: 950,
      count: 1100,
      crown: drop,
      crownBurst: land,
      winnerLabel: land + 100,
      luck: land + 1100,
      buttons: land + 1500,
    };
  }
  // The crown alone: today's winner moment.
  return {
    medalDraw: -1,
    medalBurst: -1,
    count: 1500,
    crown: 0,
    crownBurst: 1250,
    winnerLabel: 0,
    luck: 2900,
    buttons: 3300,
  };
}

type CycleResultsMomentProps = {
  visible: boolean;
  // The cycle that just ended.
  cycle: number;
  // Your points in that cycle.
  points: number;
  // The medal you earned in it, or null.
  medal: Badge | null;
  // Whether you won it (the crown).
  crowned: boolean;
  // The border you wear now (selected first in the picker).
  currentBorder: WinnerBorderId;
  // Your name and photo, for the picker's previews.
  name: string;
  url?: string;
  // Called when you pick a border in the picker.
  onSelect: (border: WinnerBorderId) => void;
  onClose: () => void;
};

export function CycleResultsMoment(props: CycleResultsMomentProps) {
  return (
    <Modal visible={props.visible} transparent animationType="fade" onRequestClose={props.onClose} statusBarTranslucent>
      {/* Mounted only while open, so the sequence starts fresh each time. */}
      {props.visible && <MomentWindow {...props} />}
    </Modal>
  );
}

function MomentWindow(props: CycleResultsMomentProps) {
  const [page, setPage] = useState<'moment' | 'picker'>('moment');
  return (
    <View style={styles.window}>
      {page === 'moment' ? (
        <Animated.View style={StyleSheet.absoluteFill} exiting={FadeOut.duration(180)}>
          <MomentContent {...props} onChooseBorder={() => setPage('picker')} />
        </Animated.View>
      ) : (
        <Animated.View style={StyleSheet.absoluteFill} entering={FadeIn.duration(260)}>
          <BorderPickerPage
            current={props.currentBorder}
            wonCycle={props.cycle}
            name={props.name}
            url={props.url}
            onWear={props.onSelect}
            onClose={props.onClose}
          />
        </Animated.View>
      )}
    </View>
  );
}

function MomentContent({
  cycle,
  points,
  medal,
  crowned,
  onChooseBorder,
  onClose,
}: CycleResultsMomentProps & { onChooseBorder: () => void }) {
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const [timeline] = useState(() => timelineFor(medal !== null, crowned));
  const shades = medal ? medalShades(medal, darkColors) : null;
  const crownOnMedal = crowned && medal !== null;

  // Medal parts.
  const medalOutline = useSharedValue(0);
  const medalFill = useSharedValue(0);
  const medalBurst = useSharedValue(0);
  const medalGlints = useSharedValue(0);
  const medalPulse = useSharedValue(1);
  const medalGlow = useSharedValue(0);
  // Crown parts.
  const crownDraw = useSharedValue(crownOnMedal ? 1 : 0);
  const crownFill = useSharedValue(crownOnMedal ? 1 : 0);
  const crownDrop = useSharedValue(0);
  const crownBurst = useSharedValue(0);
  const crownGlints = useSharedValue(0);
  const goldGlow = useSharedValue(0);
  // Text and buttons.
  const label = useSharedValue(0);
  const winnerLabel = useSharedValue(0);
  const luck = useSharedValue(0);
  const buttons = useSharedValue(0);
  // Apple's glass on the main button switches on when the buttons appear.
  const [buttonsReady, setButtonsReady] = useState(false);

  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    const at = (ms: number, run: () => void) => timers.push(setTimeout(run, ms));
    const t = timeline;

    if (reducedMotion) {
      // Everything at once; the haptic still says "you did it".
      medalOutline.value = 1;
      medalFill.value = 1;
      medalGlow.value = 0.7;
      crownDraw.value = 1;
      crownFill.value = 1;
      crownDrop.value = 1;
      goldGlow.value = crowned ? 0.7 : 0;
      label.value = 1;
      winnerLabel.value = crowned ? 1 : 0;
      luck.value = 1;
      buttons.value = 1;
      at(0, () =>
        crowned
          ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {})
          : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {})
      );
      // Just after the window's own fade-in, which would switch the glass off.
      at(400, () => setButtonsReady(true));
      return () => timers.forEach(clearTimeout);
    }

    const ease = Easing.out(Easing.cubic);
    const fadeIn = (value: SharedValue<number>, ms: number) => {
      value.value = withDelay(ms, withTiming(1, { duration: 450, easing: ease }));
    };

    if (t.medalDraw >= 0) {
      medalOutline.value = withTiming(1, { duration: 800, easing: Easing.inOut(Easing.quad) });
      medalFill.value = withDelay(800, withTiming(1, { duration: 300, easing: ease }));
      medalGlow.value = withSequence(
        withTiming(0.4, { duration: 800 }),
        withTiming(0.9, { duration: 250 }),
        withTiming(0.6, { duration: 1000 })
      );
      medalBurst.value = withDelay(t.medalBurst, withTiming(1, { duration: MEDAL_BURST_MS, easing: Easing.linear }));
      medalGlints.value = withDelay(t.medalBurst + 100, withTiming(1, { duration: 1200, easing: Easing.linear }));
      at(t.medalBurst, () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {}));
    }
    fadeIn(label, t.count);

    if (crownOnMedal) {
      // Falls like a weight (speeding up), lands, settles with a tiny bounce.
      crownDrop.value = withDelay(
        t.crown,
        withSequence(
          withTiming(1, { duration: 450, easing: Easing.in(Easing.quad) }),
          withTiming(0.94, { duration: 110, easing: Easing.out(Easing.quad) }),
          withTiming(1, { duration: 160, easing: Easing.in(Easing.quad) })
        )
      );
      // The medal gives a little under the crown's weight.
      medalPulse.value = withDelay(
        t.crownBurst,
        withSequence(withTiming(0.96, { duration: 90 }), withTiming(1, { duration: 260, easing: ease }))
      );
    } else if (crowned) {
      crownDrop.value = 1;
      crownDraw.value = withTiming(1, { duration: 1000, easing: Easing.inOut(Easing.quad) });
      crownFill.value = withDelay(1000, withTiming(1, { duration: 350, easing: ease }));
    }
    if (crowned) {
      goldGlow.value = withSequence(
        withTiming(crownOnMedal ? 0 : 0.45, { duration: crownOnMedal ? t.crownBurst : 1000 }),
        withDelay(crownOnMedal ? 0 : t.crownBurst - 1000, withTiming(1, { duration: 250 })),
        withTiming(0.7, { duration: 1200 })
      );
      if (crownOnMedal) medalGlow.value = withDelay(t.crownBurst, withTiming(0.25, { duration: 800 }));
      crownBurst.value = withDelay(t.crownBurst, withTiming(1, { duration: CROWN_BURST_MS, easing: Easing.linear }));
      crownGlints.value = withDelay(t.crownBurst + 150, withTiming(1, { duration: 1400, easing: Easing.linear }));
      fadeIn(winnerLabel, t.winnerLabel);
      // The success haptic lands with the gold burst.
      at(t.crownBurst, () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}));
    }
    fadeIn(luck, t.luck);
    fadeIn(buttons, t.buttons);
    at(t.buttons, () => setButtonsReady(true));

    return () => timers.forEach(clearTimeout);
  }, [
    reducedMotion,
    timeline,
    crowned,
    crownOnMedal,
    medalOutline,
    medalFill,
    medalBurst,
    medalGlints,
    medalPulse,
    medalGlow,
    crownDraw,
    crownFill,
    crownDrop,
    crownBurst,
    crownGlints,
    goldGlow,
    label,
    winnerLabel,
    luck,
    buttons,
  ]);

  // Each line fades in and rises a few points into place.
  const rise = (value: SharedValue<number>) => {
    'worklet';
    return { opacity: value.value, transform: [{ translateY: (1 - value.value) * 10 }] };
  };
  const labelStyle = useAnimatedStyle(() => rise(label));
  // The medal label gives way to WINNER when the crown lands.
  const medalLabelStyle = useAnimatedStyle(() => ({ opacity: 1 - winnerLabel.value }));
  const winnerLabelStyle = useAnimatedStyle(() => ({ opacity: winnerLabel.value }));
  const medalNameStyle = useAnimatedStyle(() => ({ opacity: winnerLabel.value }));
  const luckStyle = useAnimatedStyle(() => rise(luck));
  // With Apple's glass, only the button's label and sheen fade (the glass
  // itself forms in); without it, the whole button fades.
  const buttonsMoveStyle = useAnimatedStyle(() => ({
    opacity: LIQUID_GLASS_AVAILABLE ? 1 : buttons.value,
    transform: [{ translateY: (1 - buttons.value) * 10 }],
  }));
  const buttonsFadeStyle = useAnimatedStyle(() => ({ opacity: buttons.value }));
  const medalGlowStyle = useAnimatedStyle(() => ({ opacity: medalGlow.value }));
  const goldGlowStyle = useAnimatedStyle(() => ({ opacity: goldGlow.value }));
  const medalStyle = useAnimatedStyle(() => ({
    opacity: medalFill.value,
    transform: [{ scale: (0.9 + 0.1 * medalFill.value) * medalPulse.value }],
  }));
  const outlineStyle = useAnimatedStyle(() => ({ opacity: 1 - medalFill.value }));
  const crownStyle = useAnimatedStyle(() => ({
    opacity: crownOnMedal ? Math.min(1, crownDrop.value * 3) : 1,
    transform: [{ translateY: crownOnMedal ? -90 * (1 - crownDrop.value) : 0 }],
  }));
  // A ring of light that spreads out from the crown at the gold burst.
  const ringStyle = useAnimatedStyle(() => {
    const t = Math.min(1, crownBurst.value * 3);
    return {
      opacity: crownBurst.value > 0 ? 0.8 * (1 - t) : 0,
      transform: [{ scale: 0.5 + 2.2 * (1 - Math.pow(1 - t, 3)) }],
    };
  });

  // Sizes of the stage: crown on top of the medal, or either alone.
  const crownWidth = crownOnMedal ? CROWN_ON_MEDAL_WIDTH : CROWN_ALONE_WIDTH;
  const crownHeight = (crownWidth * 56) / 74;
  const stageHeight = crownOnMedal ? crownHeight - CROWN_OVERLAP + MEDAL_SIZE : medal ? MEDAL_SIZE : crownHeight;
  const stageWidth = Math.max(medal ? MEDAL_SIZE : 0, crowned ? crownWidth : 0);
  const medalTop = stageHeight - MEDAL_SIZE;
  const medalName = medal ? MEDAL_NAMES[medal] : '';

  const mainButton = crowned ? (
    <PrimaryButton
      label="Choose your border"
      onPress={onChooseBorder}
      variant="glass"
      tint={CROWN_GOLD.base}
      glassReady={buttonsReady}
      glassFormIn
      contentStyle={LIQUID_GLASS_AVAILABLE ? buttonsFadeStyle : undefined}
    />
  ) : (
    <PrimaryButton
      label="Continue"
      onPress={onClose}
      variant="glass"
      glassReady={buttonsReady}
      glassFormIn
      contentStyle={LIQUID_GLASS_AVAILABLE ? buttonsFadeStyle : undefined}
    />
  );

  return (
    <View style={[styles.screen, { paddingTop: insets.top, paddingBottom: insets.bottom + spacing.xl }]}>
      {shades && (
        <Animated.View
          style={[styles.glow, { experimental_backgroundImage: glowGradient(shades.metal) }, medalGlowStyle]}
          pointerEvents="none"
        />
      )}
      {crowned && (
        <Animated.View
          style={[styles.glow, { experimental_backgroundImage: glowGradient(CROWN_GOLD.base) }, goldGlowStyle]}
          pointerEvents="none"
        />
      )}
      <View style={styles.center}>
        <View style={{ width: stageWidth, height: stageHeight }}>
          {medal && shades && (
            <View style={[styles.medalSpot, { top: medalTop, left: (stageWidth - MEDAL_SIZE) / 2 }]}>
              {/* The outline that draws itself, then gives way to the medal. */}
              <Animated.View style={[StyleSheet.absoluteFill, outlineStyle]}>
                <MedalOutline color={shades.light} progress={medalOutline} />
              </Animated.View>
              <Animated.View style={medalStyle}>
                <Medal badge={medal} size={MEDAL_SIZE} earned onDark />
              </Animated.View>
              {!reducedMotion && (
                <>
                  <Glints progress={medalGlints} points={MEDAL_GLINTS} width={MEDAL_SIZE} height={MEDAL_SIZE} />
                  <View style={styles.burstOrigin} pointerEvents="none">
                    <Confetti
                      burst={medalBurst}
                      colors={[shades.light, shades.metal, shades.dark, '#FFFFFF']}
                      count={14}
                      power={0.7}
                      seconds={MEDAL_BURST_MS / 1000}
                    />
                  </View>
                </>
              )}
            </View>
          )}
          {crowned && (
            <Animated.View
              style={[
                styles.crownSpot,
                { width: crownWidth, height: crownHeight, left: (stageWidth - crownWidth) / 2 },
                crownStyle,
              ]}
            >
              <Animated.View
                style={[
                  styles.burstRing,
                  {
                    width: CROWN_ALONE_WIDTH,
                    height: CROWN_ALONE_WIDTH,
                    borderRadius: CROWN_ALONE_WIDTH / 2,
                    left: (crownWidth - CROWN_ALONE_WIDTH) / 2,
                    top: (crownHeight - CROWN_ALONE_WIDTH) / 2,
                  },
                  ringStyle,
                ]}
                pointerEvents="none"
              />
              <GoldCrown width={crownWidth} draw={crownDraw} fill={crownFill} />
              {!reducedMotion && (
                <>
                  <Glints
                    progress={crownGlints}
                    points={crownGlintPoints(crownWidth)}
                    width={crownWidth}
                    height={crownHeight}
                  />
                  <View style={styles.burstOrigin} pointerEvents="none">
                    <Confetti
                      burst={crownBurst}
                      colors={[CROWN_GOLD.shine, CROWN_GOLD.light, CROWN_GOLD.base, CROWN_GOLD.deep, '#FFFFFF']}
                      count={24}
                      power={1}
                      seconds={CROWN_BURST_MS / 1000}
                    />
                  </View>
                </>
              )}
            </Animated.View>
          )}
        </View>

        <Animated.View style={[styles.titleBlock, labelStyle]}>
          {/* Two labels in the same place: the medal's, then WINNER. */}
          <View style={styles.kickerSpot}>
            {medal && shades && (
              <Animated.Text
                style={[styles.kicker, { color: shades.light }, crownOnMedal && medalLabelStyle]}
                allowFontScaling={false}
              >
                {medalName.toUpperCase()} MEDAL · CYCLE {cycle}
              </Animated.Text>
            )}
            {crowned && (
              <Animated.Text
                style={[
                  styles.kicker,
                  { color: CROWN_GOLD.light },
                  crownOnMedal && [styles.kickerOver, winnerLabelStyle],
                ]}
                allowFontScaling={false}
              >
                WINNER · CYCLE {cycle}
              </Animated.Text>
            )}
          </View>
          {/* The points count up, counted on the animation thread. */}
          <View style={styles.pointsRow}>
            <CountUpNumber
              value={points}
              style={styles.points}
              delayMs={timeline.count}
              durationMs={COUNT_MS}
              instant={reducedMotion}
            />
            <Text style={styles.pointsUnit}> pts</Text>
          </View>
          {crownOnMedal && <Animated.Text style={[styles.medalName, medalNameStyle]}>{medalName} medal</Animated.Text>}
        </Animated.View>
        <Animated.View style={luckStyle}>
          <Text style={styles.luck}>
            {crowned ? `Show off your new border in Cycle ${cycle + 1}.` : `Cycle ${cycle + 1} starts now.`}
          </Text>
        </Animated.View>
      </View>

      <Animated.View style={[styles.buttons, buttonsMoveStyle]}>
        {mainButton}
        {crowned && (
          <Animated.View style={buttonsFadeStyle}>
            <PressableOpacity onPress={onClose} hitSlop={8} accessibilityRole="button" style={styles.later}>
              <Text style={styles.laterText}>Later</Text>
            </PressableOpacity>
          </Animated.View>
        )}
      </Animated.View>
      {/* Development builds only: frames per second, part by part. */}
      <MomentSpeedMeter timeline={timeline} />
    </View>
  );
}

// A soft light behind the stage, in the medal's or the crown's color.
function glowGradient(hex: string): string {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `radial-gradient(circle at 50% 38%, rgba(${r}, ${g}, ${b}, 0.36) 0%, rgba(${r}, ${g}, ${b}, 0.11) 32%, rgba(${r}, ${g}, ${b}, 0) 58%)`;
}

// The medal's hexagon outline, drawing itself as `progress` goes 0 to 1.
const AnimatedPolygon = Animated.createAnimatedComponent(Polygon);
function MedalOutline({ color, progress }: { color: string; progress: SharedValue<number> }) {
  // Six sides of the hexagon's radius each.
  const perimeter = 6 * (MEDAL_SIZE / 2 - 1);
  const props = useAnimatedProps(() => ({ strokeDashoffset: perimeter * (1 - progress.value) }));
  return (
    <Svg width={MEDAL_SIZE} height={MEDAL_SIZE}>
      <AnimatedPolygon
        points={hexagonPoints(MEDAL_SIZE, 1)}
        stroke={color}
        strokeWidth={2}
        strokeLinejoin="round"
        fill="none"
        strokeDasharray={[perimeter, perimeter]}
        animatedProps={props}
      />
    </Svg>
  );
}

// The development-only speed meter, with the part that is playing. Its
// own small component, so its updates never redraw the moment itself.
function MomentSpeedMeter({ timeline }: { timeline: Timeline }) {
  const [phase, setPhase] = useState<string>(timeline.medalDraw >= 0 ? 'medal' : 'crown');
  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    if (timeline.medalBurst >= 0) timers.push(setTimeout(() => setPhase('medal burst'), timeline.medalBurst));
    if (timeline.crown >= 0 && timeline.medalDraw >= 0)
      timers.push(setTimeout(() => setPhase('crown'), timeline.crown));
    if (timeline.crownBurst >= 0) timers.push(setTimeout(() => setPhase('crown burst'), timeline.crownBurst));
    const end = Math.max(timeline.medalBurst + MEDAL_BURST_MS, timeline.crownBurst + CROWN_BURST_MS);
    timers.push(setTimeout(() => setPhase('settled'), end));
    return () => timers.forEach(clearTimeout);
  }, [timeline]);
  return <FpsMeter phase={phase} />;
}

// ---------- Glints ----------

type GlintPoint = { x: number; y: number; at: number; size: number };

// The medal's top-left, right and bottom-left corners catch the light in
// turn (x and y as shares of the medal's box).
const MEDAL_GLINTS: GlintPoint[] = [
  { x: 0.07, y: 0.25, at: 0, size: 26 },
  { x: 0.93, y: 0.5, at: 0.3, size: 20 },
  { x: 0.5, y: 0.99, at: 0.55, size: 22 },
];

// The crown's three points (from its outline in components/WinnerBorder.tsx).
function crownGlintPoints(width: number): GlintPoint[] {
  const scale = width / CROWN_ALONE_WIDTH;
  return [
    { x: 37 / 74, y: 6 / 56, at: 0, size: 30 * scale },
    { x: 70 / 74, y: 14 / 56, at: 0.3, size: 22 * scale },
    { x: 4 / 74, y: 14 / 56, at: 0.55, size: 22 * scale },
  ];
}

function Glints({
  progress,
  points,
  width,
  height,
}: {
  progress: SharedValue<number>;
  points: GlintPoint[];
  width: number;
  height: number;
}) {
  return (
    <View style={[styles.glints, { width, height }]} pointerEvents="none">
      {points.map((point, index) => (
        <Glint key={index} progress={progress} point={point} width={width} height={height} />
      ))}
    </View>
  );
}

// A four-point flash of light: two thin crossed beams that grow, turn a
// little and vanish. Plain views moved by the GPU, nothing redrawn.
function Glint({
  progress,
  point,
  width,
  height,
}: {
  progress: SharedValue<number>;
  point: GlintPoint;
  width: number;
  height: number;
}) {
  const style = useAnimatedStyle(() => {
    // Each glint lives for 45% of the glints' time, starting at `at`.
    const t = (progress.value - point.at) / 0.45;
    if (t <= 0 || t >= 1) return { opacity: 0 };
    const pop = Math.sin(t * Math.PI);
    return { opacity: pop, transform: [{ scale: 0.2 + 0.8 * pop }, { rotate: `${t * 60}deg` }] };
  });
  const size = point.size;
  return (
    <Animated.View
      style={[
        styles.glint,
        { width: size, height: size, left: point.x * width - size / 2, top: point.y * height - size / 2 },
        style,
      ]}
    >
      <View style={[styles.beam, { width: size, height: 2, top: size / 2 - 1 }]} />
      <View style={[styles.beam, { width: 2, height: size, left: size / 2 - 1 }]} />
    </Animated.View>
  );
}

// ---------- Confetti ----------

// Air drag (per second): how fast a piece loses its launch speed. High,
// like paper, so pieces shoot up, slow almost at once, then float.
const DRAG = 2.2;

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

// `power` scales how far the pieces fly (1 for the crown's big burst).
function makePieces(colors: string[], count: number, power: number): Piece[] {
  const random = (min: number, max: number) => min + Math.random() * (max - min);
  const kinds: Piece['kind'][] = ['strip', 'strip', 'dot', 'diamond'];
  return Array.from({ length: count }, (_, index) => ({
    kind: kinds[index % kinds.length],
    color: colors[index % colors.length],
    size: random(5, 9),
    vx: random(-340, 340) * power,
    vy: random(-880, -520) * power,
    fall: random(90, 150),
    spin: random(-0.8, 0.8),
    sway: random(8, 22),
    swaySpeed: random(3, 6),
    delay: random(0, 0.12),
  }));
}

// Every piece is a plain colored view (nothing drawn inside), so even the
// big burst stays smooth.
function Confetti({
  burst,
  colors,
  count,
  power,
  seconds,
}: {
  burst: SharedValue<number>;
  colors: string[];
  count: number;
  power: number;
  seconds: number;
}) {
  // Random once per moment (the useState starter runs on the first draw only).
  const [pieces] = useState(() => makePieces(colors, count, power));
  return (
    <>
      {pieces.map((piece, index) => (
        <ConfettiPiece key={index} piece={piece} burst={burst} seconds={seconds} />
      ))}
    </>
  );
}

function ConfettiPiece({ piece, burst, seconds }: { piece: Piece; burst: SharedValue<number>; seconds: number }) {
  const width = piece.kind === 'strip' ? piece.size * 0.55 : piece.size;
  const height = piece.kind === 'strip' ? piece.size * 1.4 : piece.size;
  const style = useAnimatedStyle(() => {
    const t = burst.value * seconds - piece.delay;
    if (burst.value <= 0 || t <= 0) return { opacity: 0 };
    // Paper in air: the launch speed fades away quickly (`slowed` goes 0
    // to 1), and the piece settles into a gentle fall while swaying side
    // to side. Nothing moves fast for long, so the eye can follow it.
    const slowed = 1 - Math.exp(-DRAG * t);
    const x = (piece.vx * slowed) / DRAG + Math.sin(t * piece.swaySpeed) * piece.sway * slowed;
    const y = piece.fall * t + ((piece.vy - piece.fall) * slowed) / DRAG;
    const life = t / (seconds - piece.delay);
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
  glow: {
    ...StyleSheet.absoluteFillObject,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  medalSpot: {
    position: 'absolute',
    width: MEDAL_SIZE,
    height: MEDAL_SIZE,
  },
  crownSpot: {
    position: 'absolute',
    top: 0,
  },
  burstRing: {
    position: 'absolute',
    borderWidth: 1.5,
    borderColor: CROWN_GOLD.light,
  },
  glints: {
    position: 'absolute',
    left: 0,
    top: 0,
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
  burstOrigin: {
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
  kickerSpot: {
    alignItems: 'center',
  },
  kicker: {
    ...fonts.mono,
    fontSize: 11,
    letterSpacing: 2.5,
  },
  // WINNER sits exactly over the medal's label, to take its place.
  kickerOver: {
    position: 'absolute',
    top: 0,
  },
  pointsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    marginTop: spacing.xs,
  },
  points: {
    ...fonts.light,
    fontSize: 56,
    lineHeight: 64,
    letterSpacing: -2,
    color: darkColors.textPrimary,
  },
  pointsUnit: {
    ...fonts.primary,
    fontSize: 15,
    marginBottom: 12,
    letterSpacing: 0,
    color: darkColors.textMuted,
  },
  medalName: {
    ...fonts.primary,
    fontSize: 13,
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
