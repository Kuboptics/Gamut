import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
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
import { useModalContent } from '../hooks/useModalContent';
import { useReducedMotion } from '../hooks/useReducedMotion';
import type { Badge } from '../lib/cycle';
import { getDailyTarget } from '../lib/dailyColor';
import type { WinnerBorderId } from '../lib/winnerBorders';
import { AmbientBackground } from './AmbientBackground';
import { BorderPicker } from './BorderPicker';
import { CountUpNumber, withThousands } from './CountUpNumber';
import { FpsMeter } from './FpsMeter';
import { LIQUID_GLASS_AVAILABLE } from './GlassSurface';
import { hexagonPoints, Medal, medalShades } from './Medal';
import { PressableOpacity } from './PressableOpacity';
import { PrimaryButton } from './PrimaryButton';
import { CROWN_GOLD, GoldCrown } from './WinnerBorder';

// The cycle results moment: shown once, over Today, when a new cycle
// starts, to every player who earned a medal in the cycle that just ended,
// and to its winner(s). See the last section of
// docs/superpowers/specs/2026-12-17-cycle-winner-crown-design.md and
// direction A of docs/mockups/cycle-results.html.
//
// One hero on stage at a time (the way Apple Fitness awards and
// Duolingo's league results do it), never the medal and the crown side by
// side at full size.
//
// Beat 1, the medal (when one was earned), in seconds:
//   0.0 to 0.8  the hexagon's outline draws itself in the medal's metal
//   0.8 to 1.1  the medal fills in; a small burst in its own metal, a
//               light haptic, glints on its corners
//   1.1 to 2.2  "GOLD MEDAL · CYCLE N" and the points counting up
//   then, for a player who didn't win: "Cycle N+1 starts now." and
//   Continue.
// Beat 2, the crown (winners): the medal flies up and docks as a small
// "GOLD · 1,117 PTS" line at the top, and the crown takes the stage:
// its outline draws itself, gold fills it, then the big gold burst, a ring
// of light and the success haptic. "WINNER · CYCLE N", "Most points among
// your friends", "Wear your border all of Cycle N+1." and Choose your
// border / Later. A winner without a medal gets beat 2 alone (no line at
// the top; the points show under WINNER instead, without counting).
//
// The points never count up during the gold burst: the two together cost
// frames on the phone. With Reduce Motion everything is simply there (no
// confetti), haptics kept. A tap anywhere (but the buttons) jumps to the
// final frame.

export const MEDAL_NAMES: Record<Badge, string> = {
  bronze: 'Bronze',
  silver: 'Silver',
  gold: 'Gold',
  diamond: 'Diamond',
};

const MEDAL_SIZE = 132;
const CROWN_WIDTH = 168;
const CROWN_HEIGHT = (CROWN_WIDTH * 56) / 74;
const COUNT_MS = 1100;
const DOCK_MS = 550;
const MEDAL_BURST_MS = 2600;
const CROWN_BURST_MS = 3400;

// When each part happens, in ms from opening; -1 for a part that
// doesn't happen in this case.
type Timeline = {
  medalBurst: number; // the medal fills, its burst and glints
  count: number; // the medal's label and the points counting up
  dock: number; // the medal shrinks away to the line at the top
  crown: number; // the crown's outline starts drawing
  crownFill: number; // gold fills the crown
  crownBurst: number; // the gold burst
  crownLabel: number; // WINNER and the lines under it
  luck: number; // the closing line
  buttons: number;
};

function timelineFor(hasMedal: boolean, crowned: boolean): Timeline {
  if (hasMedal && !crowned) {
    return {
      medalBurst: 950,
      count: 1100,
      dock: -1,
      crown: -1,
      crownFill: -1,
      crownBurst: -1,
      crownLabel: -1,
      luck: 2400,
      buttons: 2750,
    };
  }
  if (hasMedal && crowned) {
    // The medal holds the stage a moment after its count ends, then docks;
    // the crown starts drawing as the medal leaves.
    const dock = 1100 + COUNT_MS + 600;
    const crown = dock + 300;
    return {
      medalBurst: 950,
      count: 1100,
      dock,
      crown,
      crownFill: crown + 900,
      crownBurst: crown + 1150,
      crownLabel: crown + 1300,
      luck: crown + 2300,
      buttons: crown + 2700,
    };
  }
  // The crown alone.
  return {
    medalBurst: -1,
    count: -1,
    dock: -1,
    crown: 0,
    crownFill: 1000,
    crownBurst: 1250,
    crownLabel: 1500,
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
  // Drawn from opening until it has faded away, so the sequence starts
  // fresh each time and the closing fade shows the moment, not a blank.
  const { shown, onDismiss } = useModalContent(props.visible);
  return (
    <Modal
      visible={props.visible}
      transparent
      animationType="fade"
      onRequestClose={props.onClose}
      onDismiss={onDismiss}
      statusBarTranslucent
    >
      {shown && <MomentWindow {...props} />}
    </Modal>
  );
}

// The moment, and the border picker, which slides up over it as Apple's
// own page sheet (no fade, so the glass buttons are there at once).
// Cancel or a swipe down goes back to the moment. Select closes the
// sheet, then hands the choice over once it has slid away, so the two
// windows never close at the same time.
function MomentWindow(props: CycleResultsMomentProps) {
  const { onSelect } = props;
  const [pickerOpen, setPickerOpen] = useState(false);
  const chosenRef = useRef<WinnerBorderId | null>(null);
  return (
    <View style={styles.window}>
      <MomentContent {...props} onChooseBorder={() => setPickerOpen(true)} />
      <BorderPicker
        visible={pickerOpen}
        current={props.currentBorder}
        wonCycle={props.cycle}
        name={props.name}
        url={props.url}
        onWear={(border) => {
          chosenRef.current = border;
          setPickerOpen(false);
        }}
        onClose={() => setPickerOpen(false)}
        onDismissed={() => {
          const chosen = chosenRef.current;
          chosenRef.current = null;
          if (chosen) onSelect(chosen);
        }}
      />
    </View>
  );
}

// The medal's size in the line at the top, and how much it shrinks to get there.
const CHIP_MEDAL_SIZE = 18;
const DOCKED_SCALE = CHIP_MEDAL_SIZE / MEDAL_SIZE;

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
  const [todayHex] = useState(() => getDailyTarget().hex);
  const shades = medal ? medalShades(medal, darkColors) : null;
  const both = medal !== null && crowned;

  // Medal parts.
  const medalOutline = useSharedValue(0);
  const medalFill = useSharedValue(0);
  const medalBurst = useSharedValue(0);
  const medalGlints = useSharedValue(0);
  const medalGlow = useSharedValue(0);
  const medalLabel = useSharedValue(0);
  // 0 while the medal holds the stage, 1 once it has docked at the top,
  // and how far it travels to get there (measured just before it goes).
  const dock = useSharedValue(0);
  const flyX = useSharedValue(0);
  const flyY = useSharedValue(0);
  // Crown parts.
  const crownDraw = useSharedValue(0);
  const crownFill = useSharedValue(0);
  const crownBurst = useSharedValue(0);
  const crownGlints = useSharedValue(0);
  const goldGlow = useSharedValue(0);
  const crownLabel = useSharedValue(0);
  // The closing line and the buttons.
  const luck = useSharedValue(0);
  const buttons = useSharedValue(0);
  // Apple's glass on the main button switches on when the buttons appear.
  const [buttonsReady, setButtonsReady] = useState(false);
  // A tap skips to the end; `reachedEnd` turns on when it plays out.
  const [skipped, setSkipped] = useState(false);
  const [reachedEnd, setReachedEnd] = useState(false);
  const finished = reducedMotion || skipped || reachedEnd;

  // Whether the success haptic has played (a tap before the gold burst
  // still plays it), and when the moment opened.
  const successPlayedRef = useRef(false);
  const openedAtRef = useRef(Date.now());
  // The big medal and its small copy in the line at the top, measured to
  // know where the medal flies.
  const medalSpotRef = useRef<View>(null);
  const chipMedalRef = useRef<View>(null);

  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    const at = (ms: number, run: () => void) => timers.push(setTimeout(run, ms));
    const t = timeline;
    const playSuccess = () => {
      successPlayedRef.current = true;
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    };

    if (reducedMotion || skipped) {
      // Everything in its final place at once (setting a value also stops
      // its running animation): for Reduce Motion, and after a tap.
      medalOutline.value = 1;
      medalFill.value = 1;
      medalBurst.value = 1;
      medalGlints.value = 1;
      medalLabel.value = 1;
      medalGlow.value = crowned ? 0 : 0.6;
      dock.value = both ? 1 : 0;
      crownDraw.value = 1;
      crownFill.value = 1;
      crownBurst.value = 1;
      crownGlints.value = 1;
      goldGlow.value = crowned ? 0.7 : 0;
      crownLabel.value = 1;
      luck.value = 1;
      buttons.value = 1;
      // The haptic still says "you did it" (once).
      if (crowned && !successPlayedRef.current) playSuccess();
      else if (reducedMotion && !crowned) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      // Not during the window's own fade-in, which would switch the glass off.
      at(Math.max(0, 400 - (Date.now() - openedAtRef.current)), () => setButtonsReady(true));
      return () => timers.forEach(clearTimeout);
    }

    const ease = Easing.out(Easing.cubic);
    const fadeIn = (value: SharedValue<number>, ms: number) => {
      value.value = withDelay(ms, withTiming(1, { duration: 450, easing: ease }));
    };

    // Beat 1: the medal.
    if (t.medalBurst >= 0) {
      medalOutline.value = withTiming(1, { duration: 800, easing: Easing.inOut(Easing.quad) });
      medalFill.value = withDelay(800, withTiming(1, { duration: 300, easing: ease }));
      const medalLight = [
        withTiming(0.4, { duration: 800 }),
        withTiming(0.9, { duration: 250 }),
        withTiming(0.6, { duration: 1000 }),
      ];
      // When the crown comes, the medal's colored light gives way to the gold one.
      medalGlow.value =
        t.dock >= 0
          ? withSequence(...medalLight, withDelay(t.dock - 2050, withTiming(0, { duration: DOCK_MS })))
          : withSequence(...medalLight);
      medalBurst.value = withDelay(t.medalBurst, withTiming(1, { duration: MEDAL_BURST_MS, easing: Easing.linear }));
      medalGlints.value = withDelay(t.medalBurst + 100, withTiming(1, { duration: 1200, easing: Easing.linear }));
      fadeIn(medalLabel, t.count);
      at(t.medalBurst, () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {}));
    }

    // The medal flies up into the line at the top, making room for the
    // crown. Measured first, so it lands exactly on its small copy.
    if (t.dock >= 0) {
      at(t.dock, () => {
        let started = false;
        const go = () => {
          if (started) return;
          started = true;
          dock.value = withTiming(1, { duration: DOCK_MS, easing: Easing.inOut(Easing.cubic) });
        };
        medalSpotRef.current?.measureInWindow((mx, my, mw, mh) => {
          chipMedalRef.current?.measureInWindow((cx, cy, cw, ch) => {
            if (mw > 0 && cw > 0) {
              flyX.value = cx + cw / 2 - (mx + mw / 2);
              flyY.value = cy + ch / 2 - (my + mh / 2);
            }
            go();
          });
        });
        // If measuring ever fails, the medal still leaves (shrinking in place).
        timers.push(setTimeout(go, 120));
      });
    }

    // Beat 2: the crown.
    if (t.crown >= 0) {
      const drawMs = t.crownFill - t.crown;
      crownDraw.value = withDelay(t.crown, withTiming(1, { duration: drawMs, easing: Easing.inOut(Easing.quad) }));
      crownFill.value = withDelay(t.crownFill, withTiming(1, { duration: 350, easing: ease }));
      // The gold light rises with the outline, flares at the burst, settles.
      goldGlow.value = withDelay(
        t.crown,
        withSequence(
          withTiming(0.45, { duration: drawMs }),
          withDelay(t.crownBurst - t.crownFill, withTiming(1, { duration: 250 })),
          withTiming(0.7, { duration: 1200 })
        )
      );
      crownBurst.value = withDelay(t.crownBurst, withTiming(1, { duration: CROWN_BURST_MS, easing: Easing.linear }));
      crownGlints.value = withDelay(t.crownBurst + 150, withTiming(1, { duration: 1400, easing: Easing.linear }));
      fadeIn(crownLabel, t.crownLabel);
      // The success haptic lands with the gold burst.
      at(t.crownBurst, playSuccess);
    }

    fadeIn(luck, t.luck);
    fadeIn(buttons, t.buttons);
    at(t.buttons, () => {
      setButtonsReady(true);
      setReachedEnd(true);
    });

    return () => timers.forEach(clearTimeout);
  }, [
    reducedMotion,
    skipped,
    timeline,
    crowned,
    both,
    medalOutline,
    medalFill,
    medalBurst,
    medalGlints,
    medalGlow,
    medalLabel,
    dock,
    flyX,
    flyY,
    crownDraw,
    crownFill,
    crownBurst,
    crownGlints,
    goldGlow,
    crownLabel,
    luck,
    buttons,
  ]);

  // Each line fades in and rises a few points into place.
  const rise = (value: SharedValue<number>) => {
    'worklet';
    return { opacity: value.value, transform: [{ translateY: (1 - value.value) * 10 }] };
  };
  // The medal's words fade away as the medal flies off.
  const medalLabelStyle = useAnimatedStyle(() => ({
    opacity: medalLabel.value * (1 - Math.min(1, dock.value * 2)),
    transform: [{ translateY: (1 - medalLabel.value) * 10 }],
  }));
  const crownLabelStyle = useAnimatedStyle(() => rise(crownLabel));
  const luckStyle = useAnimatedStyle(() => rise(luck));
  // The medal itself travels to the line at the top, shrinking to its
  // small copy's size, and hands over to that copy as it lands.
  const flyStyle = useAnimatedStyle(() => ({
    opacity: dock.value >= 1 ? 0 : 1,
    transform: [
      { translateX: flyX.value * dock.value },
      { translateY: flyY.value * dock.value },
      { scale: 1 - (1 - DOCKED_SCALE) * dock.value },
    ],
  }));
  const chipMedalStyle = useAnimatedStyle(() => ({ opacity: dock.value >= 1 ? 1 : 0 }));
  // The rest of the line fades in as the medal arrives (only a fade, so
  // the medal's landing spot never moves).
  const chipStyle = useAnimatedStyle(() => ({ opacity: Math.max(0, dock.value * 2 - 1) }));
  const medalStyle = useAnimatedStyle(() => ({
    opacity: medalFill.value,
    transform: [{ scale: 0.9 + 0.1 * medalFill.value }],
  }));
  const outlineStyle = useAnimatedStyle(() => ({ opacity: 1 - medalFill.value }));
  // With Apple's glass, only the button's label and sheen fade (the glass
  // itself forms in); without it, the whole button fades.
  const buttonsMoveStyle = useAnimatedStyle(() => ({
    opacity: LIQUID_GLASS_AVAILABLE ? 1 : buttons.value,
    transform: [{ translateY: (1 - buttons.value) * 10 }],
  }));
  const buttonsFadeStyle = useAnimatedStyle(() => ({ opacity: buttons.value }));
  const medalGlowStyle = useAnimatedStyle(() => ({ opacity: medalGlow.value }));
  const goldGlowStyle = useAnimatedStyle(() => ({ opacity: goldGlow.value }));
  // A ring of light that spreads out from the crown at the gold burst.
  const ringStyle = useAnimatedStyle(() => {
    const t = Math.min(1, crownBurst.value * 3);
    return {
      opacity: crownBurst.value > 0 ? 0.8 * (1 - t) : 0,
      transform: [{ scale: 0.5 + 2.2 * (1 - Math.pow(1 - t, 3)) }],
    };
  });

  const medalName = medal ? MEDAL_NAMES[medal] : '';

  return (
    <View style={[styles.screen, { paddingTop: insets.top, paddingBottom: insets.bottom + spacing.xl }]}>
      {/* The day's color as soft light behind everything, as on every
          screen of the app; the medal's and the crown's light go over it. */}
      <AmbientBackground hex={todayHex} />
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
      {/* A tap anywhere (but the buttons) jumps to the end. */}
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={() => setSkipped(true)}
        disabled={finished}
        accessible={false}
      />

      {/* The line the medal docks into when the crown comes. */}
      {both && medal && (
        <View style={[styles.chipSpot, { top: insets.top + spacing.lg }]} pointerEvents="none">
          <Animated.View style={[styles.chip, chipStyle]} />
          <View style={styles.chipContent}>
            <Animated.View style={chipMedalStyle}>
              <View ref={chipMedalRef} collapsable={false}>
                <Medal badge={medal} size={CHIP_MEDAL_SIZE} earned />
              </View>
            </Animated.View>
            <Animated.Text style={[styles.chipText, chipStyle]} allowFontScaling={false}>
              {medalName.toUpperCase()} · {withThousands(points)} PTS
            </Animated.Text>
          </View>
        </View>
      )}

      <View style={styles.center} pointerEvents="none">
        {/* Beat 1: the medal's stage. */}
        {medal && shades && (
          <View style={styles.stage}>
            <View style={styles.medalSpot} ref={medalSpotRef} collapsable={false}>
              <Animated.View style={[StyleSheet.absoluteFill, styles.flyer, flyStyle]}>
                {/* The outline that draws itself, then gives way to the medal. */}
                <Animated.View style={[StyleSheet.absoluteFill, outlineStyle]}>
                  <MedalOutline color={shades.light} progress={medalOutline} />
                </Animated.View>
                <Animated.View style={medalStyle}>
                  <Medal badge={medal} size={MEDAL_SIZE} earned />
                </Animated.View>
              </Animated.View>
              {!reducedMotion && (
                <>
                  <Glints progress={medalGlints} points={MEDAL_GLINTS} width={MEDAL_SIZE} height={MEDAL_SIZE} />
                  <View style={styles.burstOrigin}>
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
            <Animated.View style={[styles.titleBlock, medalLabelStyle]}>
              <Text style={[styles.kicker, { color: shades.light }]} allowFontScaling={false}>
                {medalName.toUpperCase()} MEDAL · CYCLE {cycle}
              </Text>
              {/* The points count up, counted on the animation thread. */}
              <View style={styles.pointsRow}>
                <CountUpNumber
                  value={points}
                  style={styles.points}
                  delayMs={timeline.count}
                  durationMs={COUNT_MS}
                  instant={reducedMotion || skipped}
                />
                <Text style={styles.pointsUnit} allowFontScaling={false}>
                  {' '}
                  pts
                </Text>
              </View>
            </Animated.View>
            {!crowned && (
              <Animated.View style={luckStyle}>
                <Text style={styles.luck}>Cycle {cycle + 1} starts now.</Text>
              </Animated.View>
            )}
          </View>
        )}

        {/* Beat 2: the crown's stage. */}
        {crowned && (
          <View style={styles.stage}>
            <View style={styles.crownSpot}>
              <Animated.View style={[styles.burstRing, ringStyle]} />
              <GoldCrown width={CROWN_WIDTH} draw={crownDraw} fill={crownFill} />
              {!reducedMotion && (
                <>
                  <Glints progress={crownGlints} points={CROWN_GLINTS} width={CROWN_WIDTH} height={CROWN_HEIGHT} />
                  <View style={styles.burstOrigin}>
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
            </View>
            <Animated.View style={[styles.titleBlock, crownLabelStyle]}>
              <Text style={[styles.kicker, { color: CROWN_GOLD.light }]} allowFontScaling={false}>
                WINNER · CYCLE {cycle}
              </Text>
              {/* With a medal, the points are in the line at the top.
                  Without one, they go here, shown whole (never counted
                  during the gold burst). */}
              {!medal && (
                <View style={styles.pointsRow}>
                  <Text style={styles.points} allowFontScaling={false}>
                    {withThousands(points)}
                  </Text>
                  <Text style={styles.pointsUnit} allowFontScaling={false}>
                    {' '}
                    pts
                  </Text>
                </View>
              )}
              <Text style={styles.headline}>Most points among your friends</Text>
            </Animated.View>
            <Animated.View style={luckStyle}>
              <Text style={styles.luck}>Wear your border all of Cycle {cycle + 1}.</Text>
            </Animated.View>
          </View>
        )}
      </View>

      <Animated.View style={[styles.buttons, buttonsMoveStyle]}>
        {crowned ? (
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
        )}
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
  return `radial-gradient(circle at 50% 42%, rgba(${r}, ${g}, ${b}, 0.36) 0%, rgba(${r}, ${g}, ${b}, 0.11) 32%, rgba(${r}, ${g}, ${b}, 0) 58%)`;
}

// The development-only speed meter, with the part that is playing. Its
// own small component, so its updates never redraw the moment itself.
function MomentSpeedMeter({ timeline }: { timeline: Timeline }) {
  const [phase, setPhase] = useState<string>(timeline.medalBurst >= 0 ? 'medal' : 'crown');
  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    const at = (ms: number, name: string) => {
      if (ms >= 0) timers.push(setTimeout(() => setPhase(name), ms));
    };
    at(timeline.medalBurst, 'medal burst');
    at(timeline.dock, 'dock');
    if (timeline.medalBurst >= 0) at(timeline.crown, 'crown');
    at(timeline.crownBurst, 'crown burst');
    const end = Math.max(
      timeline.medalBurst >= 0 ? timeline.medalBurst + MEDAL_BURST_MS : 0,
      timeline.crownBurst >= 0 ? timeline.crownBurst + CROWN_BURST_MS : 0
    );
    at(end, 'settled');
    return () => timers.forEach(clearTimeout);
  }, [timeline]);
  return <FpsMeter phase={phase} />;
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
  const scale = width / CROWN_WIDTH;
  return [
    { x: 37 / 74, y: 6 / 56, at: 0, size: 30 * scale },
    { x: 70 / 74, y: 14 / 56, at: 0.3, size: 22 * scale },
    { x: 4 / 74, y: 14 / 56, at: 0.55, size: 22 * scale },
  ];
}

const CROWN_GLINTS = crownGlintPoints(CROWN_WIDTH);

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
    backgroundColor: darkColors.background,
    paddingHorizontal: spacing.xl,
  },
  glow: {
    ...StyleSheet.absoluteFillObject,
  },
  // The small line the medal docks into: its medal, name and points, on
  // a faint pill (drawn as its own layer, so it can fade on its own).
  chipSpot: {
    position: 'absolute',
    alignSelf: 'center',
  },
  chip: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  chipContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: 6,
    paddingLeft: 8,
    paddingRight: 12,
  },
  chipText: {
    ...fonts.mono,
    fontSize: 11,
    letterSpacing: 1.5,
    color: darkColors.textMuted,
  },
  center: {
    flex: 1,
  },
  // Both stages sit centered in the same place; one fades as the other comes.
  stage: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  medalSpot: {
    width: MEDAL_SIZE,
    height: MEDAL_SIZE,
  },
  // Above everything else while it flies to the top.
  flyer: {
    zIndex: 1,
  },
  crownSpot: {
    width: CROWN_WIDTH,
    height: CROWN_HEIGHT,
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
  kicker: {
    ...fonts.mono,
    fontSize: 11,
    letterSpacing: 2,
  },
  headline: {
    ...fonts.primaryMedium,
    fontSize: 22,
    color: darkColors.textPrimary,
    textAlign: 'center',
    marginTop: spacing.sm,
  },
  pointsRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginTop: spacing.xs,
  },
  points: {
    ...fonts.light,
    fontSize: 56,
    lineHeight: 64,
    letterSpacing: -2,
    color: darkColors.textPrimary,
  },
  // Like the "/100" next to the result screen's score: the same light
  // font, at 40% of the number's size.
  pointsUnit: {
    ...fonts.light,
    fontSize: 22,
    color: darkColors.textMuted,
  },
  luck: {
    ...fonts.primary,
    fontSize: 15,
    color: darkColors.textMuted,
    textAlign: 'center',
    marginTop: spacing.sm,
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
