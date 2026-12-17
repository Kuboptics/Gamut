import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, Ellipse, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { darkColors } from '../constants/theme';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { cycleColors, type WinnerBorderId } from '../lib/winnerBorders';

// The cycle winner's victory borders and crown (see
// docs/superpowers/specs/2026-12-17-cycle-winner-crown-design.md).
//
// A border is drawn on a layer BEHIND the avatar's round photo, a little
// bigger than it, so rings sit just outside the photo and glows spread
// around it, without changing the avatar's own size: rows never shift.
// Every measurement is designed at an 84 pt avatar and scaled to `size`.

// The crown's gold: brighter and more metallic than the medals' muted
// gold, so a win reads as gold rather than brown. Used only for the
// crown and the winner's borders.
export const CROWN_GOLD = {
  shine: '#FFF3C4', // where light hits
  light: '#F4D47C',
  base: '#DDB04A',
  deep: '#A8781E', // the shadowed side
};
const GOLD = CROWN_GOLD.base;
const GOLD_LIGHT = CROWN_GOLD.light;

// A polished-metal gradient (light, shadow, light again), for gold rings
// and the crown. Put it inside an <Svg>'s <Defs> with a unique id.
function MetalGradient({ id }: { id: string }) {
  return (
    <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
      <Stop offset="0" stopColor={CROWN_GOLD.shine} />
      <Stop offset="0.3" stopColor={CROWN_GOLD.base} />
      <Stop offset="0.55" stopColor={CROWN_GOLD.deep} />
      <Stop offset="0.8" stopColor={CROWN_GOLD.light} />
      <Stop offset="1" stopColor={CROWN_GOLD.base} />
    </LinearGradient>
  );
}

// Room around the photo for the laurel branches and the glows, as a share
// of the avatar's size.
export const WINNER_BORDER_PAD_RATIO = 0.32;
const PAD_RATIO = WINNER_BORDER_PAD_RATIO;

// The 7-point crown outline used everywhere (same as the mockup), in a
// 74 x 56 box.
export const CROWN_PATH = 'M6 46 L4 14 L22 28 L37 6 L52 28 L70 14 L68 46 Z';
const CROWN_BASE_PATH = 'M8 52 H66';

const AnimatedView = Animated.View;
const AnimatedPath = Animated.createAnimatedComponent(Path);

type WinnerBorderProps = {
  border: WinnerBorderId;
  // The avatar's diameter in points.
  size: number;
  // The cycle that was won, for Spectrum's colors.
  wonCycle: number;
};

export function WinnerBorder({ border, size, wonCycle }: WinnerBorderProps) {
  const pad = Math.round(size * PAD_RATIO);
  const box = size + pad * 2;
  // Glows are softer on small avatars (the leaderboard's rows), where a
  // full-strength glow would spill onto the rows around it.
  const glow = size < 60 ? 0.55 : 1;
  return (
    <View pointerEvents="none" style={[styles.layer, { width: box, height: box, left: -pad, top: -pad }]}>
      {border === 'halo' && <Halo size={size} box={box} glow={glow} />}
      {border === 'spectrum' && <Spectrum size={size} box={box} wonCycle={wonCycle} glow={glow} />}
      {border === 'laurel' && <Laurel size={size} box={box} />}
      {border === 'starlight' && <Starlight size={size} box={box} />}
    </View>
  );
}

type PartProps = { size: number; box: number };
// How strong the glow is, 0 to 1 (see `glow` in WinnerBorder).
type GlowProps = { glow: number };

// A looping 0 to 1 clock for the moving borders, still at `still` when the
// iPhone's Reduce Motion setting is on.
function useLoop(durationMs: number, still: number, easing = Easing.linear): SharedValue<number> {
  const reducedMotion = useReducedMotion();
  const progress = useSharedValue(still);
  useEffect(() => {
    if (reducedMotion) {
      cancelAnimation(progress);
      progress.value = still;
      return;
    }
    progress.value = 0;
    progress.value = withRepeat(withTiming(1, { duration: durationMs, easing }), -1, false);
    return () => cancelAnimation(progress);
  }, [reducedMotion, durationMs, still, easing, progress]);
  return progress;
}

// A soft gold light around the photo, clear over the photo itself (it can
// be see-through when it shows initials). `strength` 0 to 1.
function goldGlow(strength: number) {
  return `radial-gradient(circle closest-side, rgba(244, 212, 124, 0) 58%, rgba(244, 212, 124, ${0.7 * strength}) 63%, rgba(221, 176, 74, ${0.25 * strength}) 78%, rgba(221, 176, 74, 0) 100%)`;
}

// Halo: a bright fine ring inside a gold glow that slowly breathes, with
// a point of light and its fading trail circling the ring every 5 s.
function Halo({ size, box, glow }: PartProps & GlowProps) {
  const k = size / 84;
  const c = box / 2;
  const r = size / 2 + 0.75 * k;
  const breath = useLoop(3200, 0.5, Easing.inOut(Easing.sin));
  const orbit = useLoop(5000, 0.12);
  const glowStyle = useAnimatedStyle(() => ({
    // Up and back down within one loop.
    opacity: 0.55 + 0.45 * Math.sin(breath.value * Math.PI),
    transform: [{ scale: 0.97 + 0.05 * Math.sin(breath.value * Math.PI) }],
  }));
  const orbitStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${orbit.value * 360}deg` }] }));
  // The light and its trail sit at the top of the ring; the whole layer turns.
  const trail = [0, 6, 12, 18, 24].map((degrees, index) => {
    const radians = ((-90 - degrees) * Math.PI) / 180;
    return { x: c + r * Math.cos(radians), y: c + r * Math.sin(radians), index };
  });
  return (
    <>
      <AnimatedView style={[StyleSheet.absoluteFill, glowStyle, { experimental_backgroundImage: goldGlow(glow) }]} />
      <Svg width={box} height={box} style={StyleSheet.absoluteFill}>
        <Circle cx={c} cy={c} r={r} stroke={CROWN_GOLD.shine} strokeWidth={1.5 * k} fill="none" />
      </Svg>
      <AnimatedView style={[StyleSheet.absoluteFill, orbitStyle]}>
        <Svg width={box} height={box}>
          {trail.map((point) => (
            <Circle
              key={point.index}
              cx={point.x}
              cy={point.y}
              r={(2.6 - point.index * 0.4) * k}
              fill="#FFFFFF"
              opacity={1 - point.index * 0.2}
            />
          ))}
        </Svg>
      </AnimatedView>
    </>
  );
}

// Spectrum: a ring of the ten day colors of the cycle that was won,
// slowly turning one way (14 s a turn), its colored glow breathing, and a
// white streak of light running the other way around it every 3.5 s.
function Spectrum({ size, box, wonCycle, glow }: PartProps & GlowProps & { wonCycle: number }) {
  const k = size / 84;
  const c = box / 2;
  const colors = cycleColors(wonCycle);
  const turn = useLoop(14000, 0);
  const streak = useLoop(3500, 0.3);
  const turnStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value * 360}deg` }] }));
  const glowStyle = useAnimatedStyle(() => ({ opacity: 0.6 + 0.4 * Math.sin(turn.value * Math.PI * 8) }));
  const streakStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${-streak.value * 360}deg` }] }));
  const ring = (r: number, width: number, opacity: number) => {
    const circumference = 2 * Math.PI * r;
    const segment = circumference / colors.length;
    // Each color is one arc of the circle, drawn by showing only a
    // segment-long dash of a full circle and shifting where it starts.
    return colors.map((hex, index) => (
      <Circle
        key={`${r}-${index}`}
        cx={c}
        cy={c}
        r={r}
        stroke={hex}
        strokeOpacity={opacity}
        strokeWidth={width}
        strokeDasharray={[segment + 0.5, circumference]}
        strokeDashoffset={-segment * index}
        fill="none"
        transform={`rotate(-90 ${c} ${c})`}
      />
    ));
  };
  const r = size / 2 + 2 * k;
  const streakLength = 2 * Math.PI * r * 0.1;
  return (
    <>
      <AnimatedView style={[StyleSheet.absoluteFill, turnStyle]}>
        <AnimatedView style={[StyleSheet.absoluteFill, glowStyle]}>
          <Svg width={box} height={box}>
            {ring(size / 2 + 6 * k, 12 * k, 0.22 * glow)}
          </Svg>
        </AnimatedView>
        <Svg width={box} height={box} style={StyleSheet.absoluteFill}>
          {ring(r, 4 * k, 1)}
        </Svg>
      </AnimatedView>
      <AnimatedView style={[StyleSheet.absoluteFill, streakStyle]}>
        <Svg width={box} height={box}>
          <Circle
            cx={c}
            cy={c}
            r={r}
            stroke="#FFFFFF"
            strokeOpacity={0.9}
            strokeWidth={4 * k}
            strokeLinecap="round"
            strokeDasharray={[streakLength, 2 * Math.PI * r]}
            fill="none"
            transform={`rotate(-90 ${c} ${c})`}
          />
        </Svg>
      </AnimatedView>
    </>
  );
}

// Laurel: polished gold laurel branches rising up both sides from beneath
// the photo, and a faint gold hairline ring. Every 3.5 s a wave of light
// climbs the leaves from the stems to the tips.
const LEAVES_PER_SIDE = 9;

function Laurel({ size, box }: PartProps) {
  const k = size / 84;
  const c = box / 2;
  const r = size / 2 + 7 * k; // the branches' stem, just outside the photo
  // -1 means Reduce Motion: no wave.
  const wave = useLoop(3500, -1);
  const stems: React.ReactNode[] = [];
  const leaves: React.ReactNode[] = [];
  const shines: React.ReactNode[] = [];
  for (const side of [-1, 1]) {
    // Angles in degrees from the bottom of the circle, going up each side.
    const toPoint = (fromBottom: number) => {
      // 90 degrees is straight down on screen; one side goes clockwise, the
      // other counterclockwise.
      const radians = ((90 + side * fromBottom) * Math.PI) / 180;
      return { x: c + r * Math.cos(radians), y: c + r * Math.sin(radians) };
    };
    let stem = '';
    for (let a = 10; a <= 160; a += 5) {
      const point = toPoint(a);
      stem += `${a === 10 ? 'M' : 'L'}${point.x.toFixed(2)} ${point.y.toFixed(2)} `;
    }
    stems.push(<Path key={`stem${side}`} d={stem} stroke={GOLD} strokeWidth={1.2 * k} fill="none" />);
    for (let leaf = 0; leaf < LEAVES_PER_SIDE; leaf++) {
      const a = 18 + leaf * 16;
      const point = toPoint(a);
      // The direction the stem runs at this point (pointing up the
      // branch), in degrees, so leaves can grow out on both sides of it.
      const along = 90 + side * a + side * 90;
      const scale = 1 - leaf * 0.06;
      for (const out of [1, -1]) {
        const angle = along + out * 35 * side + 90;
        const shape = {
          cx: 0,
          cy: -5 * k,
          rx: 2.6 * k * scale,
          ry: 6.5 * k * scale,
          transform: `translate(${point.x.toFixed(2)} ${point.y.toFixed(2)}) rotate(${angle.toFixed(1)})`,
        };
        const key = `${side}-${leaf}-${out}`;
        leaves.push(<Ellipse key={key} {...shape} fill="url(#laurelGold)" />);
        shines.push(<LeafShine key={key} shape={shape} wave={wave} at={leaf / LEAVES_PER_SIDE} />);
      }
    }
  }
  return (
    <Svg width={box} height={box} style={StyleSheet.absoluteFill}>
      <Defs>
        <LinearGradient id="laurelGold" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={CROWN_GOLD.shine} />
          <Stop offset="0.45" stopColor={CROWN_GOLD.base} />
          <Stop offset="1" stopColor={CROWN_GOLD.deep} />
        </LinearGradient>
      </Defs>
      <Circle
        cx={c}
        cy={c}
        r={size / 2 + 0.5 * k}
        stroke={GOLD_LIGHT}
        strokeOpacity={0.5}
        strokeWidth={1 * k}
        fill="none"
      />
      {stems}
      {leaves}
      {shines}
    </Svg>
  );
}

const AnimatedEllipse = Animated.createAnimatedComponent(Ellipse);

// The light on one leaf: lit as the wave passes its place on the branch
// (`at`, 0 at the stem to 1 at the tip).
function LeafShine({
  shape,
  wave,
  at,
}: {
  shape: { cx: number; cy: number; rx: number; ry: number; transform: string };
  wave: SharedValue<number>;
  at: number;
}) {
  const props = useAnimatedProps(() => {
    if (wave.value < 0) return { opacity: 0 };
    // The wave climbs during the first 60% of the loop, then rests.
    const front = wave.value / 0.6;
    const distance = Math.abs(front - at);
    return { opacity: Math.max(0, 1 - distance * 5) * 0.9 };
  });
  return <AnimatedEllipse {...shape} fill={CROWN_GOLD.shine} animatedProps={props} />;
}

// Starlight: a fine gold ring with small four-point stars around it,
// each twinkling in turn, like light catching on gold. Still (all lit)
// with Reduce Motion.
const STARS = [
  // angle in degrees (0 = right, 90 = down), distance out and size, at 84 pt
  { angle: -50, out: 9, size: 7 },
  { angle: -15, out: 6, size: 4.5 },
  { angle: 25, out: 10, size: 6 },
  { angle: 70, out: 6, size: 4 },
  { angle: 115, out: 9, size: 6.5 },
  { angle: 160, out: 6, size: 4.5 },
  { angle: 200, out: 10, size: 6 },
  { angle: 238, out: 6, size: 4 },
];
const STAR_PATH = 'M0 -1 Q0.16 -0.16 1 0 Q0.16 0.16 0 1 Q-0.16 0.16 -1 0 Q-0.16 -0.16 0 -1 Z';

function Starlight({ size, box }: PartProps) {
  const k = size / 84;
  const c = box / 2;
  const progress = useLoop(3200, -1);
  return (
    <>
      <Svg width={box} height={box} style={StyleSheet.absoluteFill}>
        <Defs>
          <MetalGradient id="starMetal" />
        </Defs>
        <Circle cx={c} cy={c} r={size / 2 + 1 * k} stroke="url(#starMetal)" strokeWidth={2 * k} fill="none" />
      </Svg>
      {STARS.map((star, index) => {
        const radians = (star.angle * Math.PI) / 180;
        const distance = size / 2 + star.out * k;
        return (
          <Star
            key={index}
            progress={progress}
            offset={index / STARS.length}
            x={c + distance * Math.cos(radians)}
            y={c + distance * Math.sin(radians)}
            size={star.size * k * 2}
          />
        );
      })}
    </>
  );
}

function Star({
  progress,
  offset,
  x,
  y,
  size,
}: {
  progress: SharedValue<number>;
  offset: number;
  x: number;
  y: number;
  size: number;
}) {
  const style = useAnimatedStyle(() => {
    // progress is -1 when Reduce Motion is on: every star simply lit.
    if (progress.value < 0) return { opacity: 0.85, transform: [{ scale: 1 }] };
    // Each star brightens and grows once per loop, at its own moment.
    const phase = (progress.value + offset) % 1;
    const glow = Math.pow(Math.max(0, Math.sin(phase * Math.PI * 2)), 2);
    return { opacity: 0.35 + 0.65 * glow, transform: [{ scale: 0.6 + 0.4 * glow }] };
  });
  return (
    <AnimatedView style={[styles.star, { width: size, height: size, left: x - size / 2, top: y - size / 2 }, style]}>
      <Svg width={size} height={size} viewBox="-1 -1 2 2">
        <Path d={STAR_PATH} fill={CROWN_GOLD.shine} />
      </Svg>
    </AnimatedView>
  );
}

// The small gold crown worn on a winner's avatar: the same three-point
// silhouette as the moment's big crown, simplified to read at 10 to 30 pt.
// Each point ends in a round jewel and the crown sits on its own band,
// the way Apple draws its crown symbol. It stands centered on top of the
// avatar, its band just clear of the photo and resting on the border's
// ring, upright and never overlapping the face. A thin cut of the page's
// black around it keeps it crisp over stars, glows and photos.
// Drawn in an 82 x 66 box (the crown is 74 x 62, plus room for the
// black cut). `size` is the box's width in points.
const BADGE_BODY = 'M10 41 L7 18 L23 30 L37 12 L51 30 L67 18 L64 41 Z';
const BADGE_JEWELS = [
  { cx: 7, cy: 15, r: 5 },
  { cx: 37, cy: 8, r: 6 },
  { cx: 67, cy: 15, r: 5 },
];
const BADGE_BAND = { x: 10, y: 46, width: 54, height: 9, rx: 3 };
const BADGE_VIEW = { width: 82, height: 66 };

export function CrownBadge({ size, avatarSize }: { size: number; avatarSize: number }) {
  const height = (size * BADGE_VIEW.height) / BADGE_VIEW.width;
  // The band's bottom stops this far above the photo, where the borders'
  // rings are (about 3 pt on an 84 pt avatar).
  const lift = Math.max(1, avatarSize * 0.035);
  // The box has a little air under the band (from 55 down to 62).
  const airBelow = (height * 7) / BADGE_VIEW.height;
  const cut = darkColors.background;
  return (
    <View
      pointerEvents="none"
      style={[styles.crownBadge, { width: size, height, top: -height + airBelow - lift, marginLeft: -size / 2 }]}
    >
      <Svg width={size} height={height} viewBox={`-4 -4 ${BADGE_VIEW.width} ${BADGE_VIEW.height}`}>
        <Defs>
          <LinearGradient id="badgeGold" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={CROWN_GOLD.shine} />
            <Stop offset="0.45" stopColor={CROWN_GOLD.light} />
            <Stop offset="1" stopColor={CROWN_GOLD.base} />
          </LinearGradient>
          <LinearGradient id="badgeBand" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor={CROWN_GOLD.deep} />
            <Stop offset="0.5" stopColor={CROWN_GOLD.light} />
            <Stop offset="1" stopColor={CROWN_GOLD.deep} />
          </LinearGradient>
        </Defs>
        {/* The black cut first, as a wide outline under every part. */}
        <Path d={BADGE_BODY} fill={cut} stroke={cut} strokeWidth={7} strokeLinejoin="round" />
        {BADGE_JEWELS.map((jewel) => (
          <Circle key={jewel.cx} {...jewel} fill={cut} stroke={cut} strokeWidth={7} />
        ))}
        <Rect {...BADGE_BAND} fill={cut} stroke={cut} strokeWidth={7} />
        {/* Then the gold. */}
        <Path d={BADGE_BODY} fill="url(#badgeGold)" stroke="url(#badgeGold)" strokeWidth={2} strokeLinejoin="round" />
        {BADGE_JEWELS.map((jewel) => (
          <Circle key={`gold${jewel.cx}`} {...jewel} fill={CROWN_GOLD.shine} />
        ))}
        <Rect {...BADGE_BAND} fill="url(#badgeBand)" />
      </Svg>
    </View>
  );
}

// The big crown of the winner moment. `draw` goes 0 to 1 as its outline
// draws itself; `fill` goes 0 to 1 as the gold fills it in. The gold is
// drawn once and only faded in (a moving light inside it made the drawing
// repaint every frame, which stuttered the confetti).
export function GoldCrown({
  width,
  draw,
  fill,
}: {
  width: number;
  draw: SharedValue<number>;
  fill: SharedValue<number>;
}) {
  const height = (width * 56) / 74;
  // The outline's length in the 74 x 56 box (about 225 for the crown and
  // 58 for the base line), rounded up so one dash covers all of it.
  const outlineLength = 290;
  const outlineProps = useAnimatedProps(() => ({ strokeDashoffset: outlineLength * (1 - draw.value) }));
  const fillStyle = useAnimatedStyle(() => ({ opacity: fill.value }));
  return (
    <View style={{ width, height }}>
      <AnimatedView style={[StyleSheet.absoluteFill, fillStyle]}>
        <Svg width={width} height={height} viewBox="0 0 74 56">
          <Defs>
            <MetalGradient id="crownGold" />
          </Defs>
          <Path d={CROWN_PATH} fill="url(#crownGold)" />
          <Path d={CROWN_BASE_PATH} stroke="url(#crownGold)" strokeWidth={4} strokeLinecap="round" />
        </Svg>
      </AnimatedView>
      <Svg width={width} height={height} viewBox="0 0 74 56" style={StyleSheet.absoluteFill}>
        <AnimatedPath
          d={`${CROWN_PATH} ${CROWN_BASE_PATH}`}
          stroke={GOLD_LIGHT}
          strokeWidth={2.2}
          strokeLinejoin="round"
          strokeLinecap="round"
          fill="none"
          strokeDasharray={[outlineLength, outlineLength]}
          animatedProps={outlineProps}
        />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  layer: {
    position: 'absolute',
  },
  star: {
    position: 'absolute',
  },
  crownBadge: {
    position: 'absolute',
    left: '50%',
  },
});
