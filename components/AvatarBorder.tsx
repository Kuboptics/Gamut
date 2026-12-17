import { NavigationContext } from '@react-navigation/native';
import { useContext, useEffect, useId, useMemo, useState, type ReactNode } from 'react';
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
import Svg, {
  Circle,
  Defs,
  Ellipse,
  G,
  LinearGradient,
  Path,
  RadialGradient,
  Stop,
  Text as SvgText,
} from 'react-native-svg';

import { useReducedMotion } from '../hooks/useReducedMotion';
import { borderLegend, cycleColors, type BorderId } from '../lib/borders';
import { getDailyTargetForKey } from '../lib/dailyColor';
import { todayKey } from '../lib/streak';

// The borders worn around players' photos (see
// docs/superpowers/specs/2026-12-17-border-collection-design.md and the
// mockup docs/mockups/border-metal.html): Winner, worn by a cycle's
// winner, and the five unlocked by playing.
//
// Each border is polished metal lit by a light that slowly circles it on
// its own, so the shine travels around the ring and over the stars,
// leaves, facets or colors. On large avatars (profiles, the borders grid)
// the Winner border also carries an inscription of the win, like the edge
// of a coin: WINNER, the cycle, its dates.
//
// A border is drawn on a layer BEHIND the avatar's round photo, a little
// bigger than it, so rings sit just outside the photo and glows spread
// around it, without changing the avatar's own size: rows never shift.
// Every measurement is designed at an 84 pt avatar and scaled to `size`.
//
// Speed: only opacity and transform move, never the drawings themselves.
// The ring's shine is a drawing that turns to face the light, and lit
// letters, leaves and stars are drawn once in bright gold in a few layers
// that brighten as the light comes near.

// The winners' gold: brighter and more metallic than the medals' muted
// gold, so a win reads as gold rather than brown. Used only for the
// crown and the winner's borders.
export const CROWN_GOLD = {
  shine: '#FFF3C4', // where light hits
  light: '#F4D47C',
  base: '#DDB04A',
  deep: '#A8781E', // the shadowed side
};

// The metals a lit ring can be made of, from where the light hits to the
// far side away from it.
type Metal = { shine: string; light: string; base: string; deep: string; shadow: string };
const WINNER_GOLD: Metal = { ...CROWN_GOLD, shadow: '#6E4E12' };
// The Gold and Diamond medals' own colors (theme tierGold #E0A24E and
// tierDiamond #5CD5E0), polished the same way.
const MEDAL_GOLD: Metal = { shine: '#FCE6BE', light: '#F0BF77', base: '#E0A24E', deep: '#9A6828', shadow: '#553812' };
const DIAMOND_ICE: Metal = { shine: '#FFFFFF', light: '#BDF2F7', base: '#5CD5E0', deep: '#2B8D9A', shadow: '#154C55' };

// A polished-metal gradient (light, shadow, light again), for the big
// crown. Put it inside an <Svg>'s <Defs> with a unique id.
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

// Room around the photo for the laurels, stars, glows and inscription, as
// a share of the avatar's size.
export const BORDER_PAD_RATIO = 0.32;
const PAD_RATIO = BORDER_PAD_RATIO;
// How far past the photo's edge an inscription reaches, as a share of the
// photo's size (the Winner letters' outer edge, about 14 pt on an 84 pt avatar).
export const BORDER_TEXT_REACH = 0.17;

// Avatars at least this big carry the Winner inscription; smaller ones
// (the leaderboard's rows) keep the metal and the light, without letters.
const INSCRIBED_MIN_SIZE = 80;

// The crown outline of the big crown in the cycle results moment, in a
// 74 x 56 box.
export const CROWN_PATH = 'M6 46 L4 14 L22 28 L37 6 L52 28 L70 14 L68 46 Z';
const CROWN_BASE_PATH = 'M8 52 H66';

const AnimatedView = Animated.View;
const AnimatedPath = Animated.createAnimatedComponent(Path);

type AvatarBorderProps = {
  border: BorderId;
  // The avatar's diameter in points.
  size: number;
  // The cycle just finished: the Winner inscription names it (the cycle
  // that was won) and Spectrum shows its day colors. (Not the current
  // cycle, whose coming days' colors must stay secret.)
  lastCycle: number;
  // The Creator border's serial: 1 for Hadrien, 2 for Faith.
  serial?: number;
  // The Creator border calibrates as it appears (the profile sheet's photo).
  calibrate?: boolean;
  // Holds the light still (the borders list's previews, friend lists, the
  // photo viewer). A still border is drawn flat, as a few plain pictures,
  // which is far lighter than the moving layers.
  still?: boolean;
};

// Large avatars (the profile sheet's photo) draw their moving layers at
// normal resolution: at that size the detail is already there, and double
// would cost about four times the memory.
const SUPERSAMPLE_MAX_SIZE = 120;

export function AvatarBorder({ border, size, lastCycle, serial, calibrate = false, still = false }: AvatarBorderProps) {
  const pad = Math.round(size * PAD_RATIO);
  const box = size + pad * 2;
  const light: Light = {
    ...useCirclingLight(still),
    sample: size >= SUPERSAMPLE_MAX_SIZE ? 1 : SUPERSAMPLE,
  };
  const look: LookProps = {
    size,
    box,
    k: size / 84,
    light,
    inscribed: size >= INSCRIBED_MIN_SIZE,
    lastCycle,
    serial,
    calibrate,
    // Glows are softer on small avatars (the leaderboard's rows), where a
    // full-strength glow would spill onto the rows around it.
    glow: size < 60 ? 0.55 : 1,
  };
  return (
    <View pointerEvents="none" style={[styles.layer, { width: box, height: box, left: -pad, top: -pad }]}>
      {border === 'winner' && <Starlight {...look} />}
      {border === 'halo' && <Halo {...look} />}
      {border === 'laurel' && <Laurel {...look} />}
      {border === 'spectrum' && <Spectrum {...look} />}
      {border === 'gold' && <GoldMedal {...look} />}
      {border === 'diamond' && <Diamond {...look} />}
      {border === 'creator' && <Creator {...look} />}
    </View>
  );
}

// ---------- The light ----------

type Light = {
  // Where the light is, in degrees around the avatar: 0 is the top, 90
  // the right side, and so on clockwise.
  angle: SharedValue<number>;
  // How strong the shine is, 0 to 1.
  strength: SharedValue<number>;
  // Never moves (a still border, or Reduce Motion): drawn flat.
  still: boolean;
  // How much finer than the screen the moving layers are drawn.
  sample: number;
};

// Where the light starts, and where it stays with Reduce Motion: the
// upper left, like the ambient glow.
const REST_ANGLE = -35;
const STRENGTH = 0.85;
// One full turn of the light around the avatar.
const TURN_MS = 6000;

// The light circles the avatar on its own, slowly and steadily, so the
// shine travels around the ring and lights each star, leaf or letter in
// turn. Still with Reduce Motion, or when asked to be (`still`). It pauses
// while its screen is hidden (another tab, or a screen pushed over it),
// since the tab bar keeps visited tabs alive in the background, and picks
// up where it stopped when the screen shows again.
function useCirclingLight(stillAsked: boolean): Light {
  const still = useReducedMotion() || stillAsked;
  const visible = useScreenVisible();
  const angle = useSharedValue(REST_ANGLE);
  const strength = useSharedValue(STRENGTH);
  useEffect(() => {
    if (still) {
      cancelAnimation(angle);
      angle.value = REST_ANGLE;
      return;
    }
    if (!visible) {
      cancelAnimation(angle);
      return;
    }
    // From wherever it stopped, one full turn, again and again.
    const from = angle.value;
    angle.value = withRepeat(withTiming(from + 360, { duration: TURN_MS, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(angle);
  }, [still, visible, angle]);
  return { angle, strength, still, sample: SUPERSAMPLE };
}

// Whether the screen this avatar is on is the one showing. Outside any
// screen (which shouldn't happen), always true.
function useScreenVisible(): boolean {
  const navigation = useContext(NavigationContext);
  const [visible, setVisible] = useState(() => navigation?.isFocused() ?? true);
  useEffect(() => {
    if (!navigation) return;
    const offFocus = navigation.addListener('focus', () => setVisible(true));
    const offBlur = navigation.addListener('blur', () => setVisible(false));
    return () => {
      offFocus();
      offBlur();
    };
  }, [navigation]);
  return visible;
}

// How lit a spot at `at` degrees is: 1 facing the light, falling to 0 a
// quarter turn away. A higher `sharp` makes the lit spot narrower.
function lightOn(at: number, angle: number, sharp: number): number {
  'worklet';
  return Math.pow(Math.max(0, Math.cos(((at - angle) * Math.PI) / 180)), sharp);
}

type LookProps = {
  size: number;
  box: number;
  // The scale, 1 at an 84 pt avatar.
  k: number;
  light: Light;
  // Large enough for the Winner inscription.
  inscribed: boolean;
  lastCycle: number;
  // How strong the glows are, 0 to 1.
  glow: number;
  // The Creator border only.
  serial?: number;
  calibrate: boolean;
};

// A point on a circle around the avatar's center, `angle` degrees
// clockwise from the top.
function pointAt(c: number, r: number, angle: number) {
  const radians = ((angle - 90) * Math.PI) / 180;
  return { x: c + r * Math.cos(radians), y: c + r * Math.sin(radians) };
}

// ---------- Shared parts ----------

// Moving layers (turning or growing) are drawn at twice the screen's
// resolution and shrunk back to size. iOS moves a layer as a flat picture,
// and a picture drawn at exactly screen size goes soft and jagged at its
// fine edges once it is turned or scaled; with twice the detail, it stays
// sharp.
const SUPERSAMPLE = 2;

function SharpSvg({ box, sample, children }: { box: number; sample: number; children: ReactNode }) {
  const big = box * sample;
  return (
    <View
      style={{
        position: 'absolute',
        width: big,
        height: big,
        left: (box - big) / 2,
        top: (box - big) / 2,
        transform: [{ scale: 1 / sample }],
      }}
    >
      <Svg width={big} height={big} viewBox={`0 0 ${box} ${box}`}>
        {children}
      </Svg>
    </View>
  );
}

// A ring of polished metal whose shine faces the light. The ring is drawn
// lit from the top (bright there, through the metal, to shadow at the
// bottom) and the whole drawing turns to the light's angle: on a circle,
// turning only moves where the shine is.
function LitRing({
  box,
  r,
  width,
  light,
  metal = WINNER_GOLD,
}: {
  box: number;
  r: number;
  width: number;
  light: Light;
  // null for a ring of another material (Spectrum's colors), which only
  // gets the white glint.
  metal?: Metal | null;
}) {
  const c = box / 2;
  const turnStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${light.angle.value}deg` }] }));
  const glintStyle = useAnimatedStyle(() => ({
    opacity: 0.35 + 0.65 * light.strength.value,
    transform: [{ rotate: `${light.angle.value}deg` }],
  }));
  // Gradient ids must be unique per drawing on the screen.
  const id = `ring${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  if (light.still) {
    // Drawn flat, lit from where the light rests: the same picture as the
    // turned layers, in one drawing and with nothing moving.
    const lit = pointAt(c, r, REST_ANGLE);
    return (
      <Svg width={box} height={box} style={StyleSheet.absoluteFill}>
        <Defs>
          {metal && (
            <RadialGradient id={id} cx={lit.x} cy={lit.y} r={box * 0.62} gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor={metal.shine} />
              <Stop offset="0.22" stopColor={metal.light} />
              <Stop offset="0.5" stopColor={metal.base} />
              <Stop offset="0.8" stopColor={metal.deep} />
              <Stop offset="1" stopColor={metal.shadow} />
            </RadialGradient>
          )}
          <RadialGradient id={`${id}g`} cx={lit.x} cy={lit.y} r={box * 0.2} gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity={1} />
            <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        {metal && <Circle cx={c} cy={c} r={r} stroke={`url(#${id})`} strokeWidth={width} fill="none" />}
        <Circle
          cx={c}
          cy={c}
          r={r}
          stroke={`url(#${id}g)`}
          strokeOpacity={0.35 + 0.65 * STRENGTH}
          strokeWidth={width}
          fill="none"
        />
      </Svg>
    );
  }
  return (
    <>
      {metal && (
        <AnimatedView style={[StyleSheet.absoluteFill, turnStyle]}>
          <SharpSvg box={box} sample={light.sample}>
            <Defs>
              <RadialGradient id={id} cx={c} cy={c - r} r={box * 0.62} gradientUnits="userSpaceOnUse">
                <Stop offset="0" stopColor={metal.shine} />
                <Stop offset="0.22" stopColor={metal.light} />
                <Stop offset="0.5" stopColor={metal.base} />
                <Stop offset="0.8" stopColor={metal.deep} />
                <Stop offset="1" stopColor={metal.shadow} />
              </RadialGradient>
            </Defs>
            <Circle cx={c} cy={c} r={r} stroke={`url(#${id})`} strokeWidth={width} fill="none" />
          </SharpSvg>
        </AnimatedView>
      )}
      <AnimatedView style={[StyleSheet.absoluteFill, glintStyle]}>
        <SharpSvg box={box} sample={light.sample}>
          <Defs>
            <RadialGradient id={`${id}g`} cx={c} cy={c - r} r={box * 0.2} gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor="#FFFFFF" stopOpacity={1} />
              <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx={c} cy={c} r={r} stroke={`url(#${id}g)`} strokeWidth={width} fill="none" />
        </SharpSvg>
      </AnimatedView>
    </>
  );
}

// Parts that light up as the light comes near, grouped by where they sit
// around the avatar: each group is drawn once, in its lit color, in a
// layer whose opacity follows the light. (One layer per group rather than
// per part keeps the number of moving layers small.)
type LitPart = { at: number; node: ReactNode };
const SECTORS = 10;

function LitSectors({
  box,
  parts,
  light,
  sharp,
  max,
}: {
  box: number;
  parts: LitPart[];
  light: Light;
  sharp: number;
  // The brightest the lit layer gets, 0 to 1.
  max: number;
}) {
  const groups = useMemo(() => {
    const byIndex = new Map<number, ReactNode[]>();
    for (const part of parts) {
      const index = Math.round((((part.at % 360) + 360) % 360) / (360 / SECTORS)) % SECTORS;
      byIndex.set(index, [...(byIndex.get(index) ?? []), part.node]);
    }
    return [...byIndex.entries()];
  }, [parts]);
  if (light.still) {
    // Drawn flat: only the groups the resting light reaches, in one
    // drawing, each as bright as the light makes it.
    return (
      <Svg width={box} height={box} style={StyleSheet.absoluteFill}>
        {groups.map(([index, nodes]) => {
          const opacity = max * lightOn((index * 360) / SECTORS, REST_ANGLE, sharp) * STRENGTH;
          return opacity > 0.02 ? (
            <G key={index} opacity={opacity}>
              {nodes}
            </G>
          ) : null;
        })}
      </Svg>
    );
  }
  return (
    <>
      {groups.map(([index, nodes]) => (
        <Sector key={index} at={(index * 360) / SECTORS} box={box} light={light} sharp={sharp} max={max}>
          {nodes}
        </Sector>
      ))}
    </>
  );
}

function Sector({
  at,
  box,
  light,
  sharp,
  max,
  children,
}: {
  at: number;
  box: number;
  light: Light;
  sharp: number;
  max: number;
  children: ReactNode;
}) {
  const style = useAnimatedStyle(() => ({
    opacity: max * lightOn(at, light.angle.value, sharp) * light.strength.value,
  }));
  return (
    <AnimatedView style={[StyleSheet.absoluteFill, style]}>
      <Svg width={box} height={box}>
        {children}
      </Svg>
    </AnimatedView>
  );
}

// The inscription's letters, laid one by one around a circle so each can
// be colored or lit on its own. `from` and `to` are the arc in degrees
// (0 = top, clockwise). `flip` turns words on the lower half the right way
// up, reading left to right.
type Glyph = { char: string; at: number; flip: boolean };

function glyphsOnArc(text: string, from: number, to: number, flip = false): Glyph[] {
  const chars = flip ? [...text].reverse() : [...text];
  return chars.map((char, index) => ({ char, at: from + ((to - from) * (index + 0.5)) / chars.length, flip }));
}

// How many degrees one letter takes on a circle of radius `r`, tracked
// out like the app's other uppercase captions.
function letterDegrees(fontSize: number, r: number): number {
  return ((fontSize * 0.85) / r) * (180 / Math.PI);
}

function glyphNodes(
  glyphs: Glyph[],
  c: number,
  r: number,
  fontSize: number,
  fill: string | ((glyph: Glyph) => string),
  keyPrefix: string
): LitPart[] {
  return glyphs.map((glyph, index) => {
    const { x, y } = pointAt(c, r, glyph.at);
    return {
      at: glyph.at,
      node: (
        <SvgText
          key={`${keyPrefix}${index}`}
          x={x}
          y={y}
          // Centers the capital letters on the circle.
          dy={fontSize * 0.36}
          fontSize={fontSize}
          fontFamily="SpaceMono_400Regular"
          textAnchor="middle"
          fill={typeof fill === 'function' ? fill(glyph) : fill}
          transform={`rotate(${glyph.flip ? glyph.at + 180 : glyph.at} ${x} ${y})`}
        >
          {glyph.char}
        </SvgText>
      ),
    };
  });
}

function legendFontSize(k: number): number {
  return Math.max(6, 6.8 * k);
}

// ---------- Starlight ----------

// Winner: a fine ring of polished gold with four-point stars around it.
// The stars nearest the light flare and turn a little. With the
// inscription, three stars become the separators between its words.
const STARS = [
  // angle in degrees (0 = top, clockwise), distance out and size, at 84 pt
  { angle: 40, out: 9, size: 7 },
  { angle: 75, out: 6, size: 4.5 },
  { angle: 115, out: 10, size: 6 },
  { angle: 160, out: 6, size: 4 },
  { angle: 205, out: 9, size: 6.5 },
  { angle: 250, out: 6, size: 4.5 },
  { angle: 290, out: 10, size: 6 },
  { angle: 328, out: 6, size: 4 },
];
const STAR_PATH = 'M0 -1 Q0.16 -0.16 1 0 Q0.16 0.16 0 1 Q-0.16 0.16 -1 0 Q-0.16 -0.16 0 -1 Z';

function Starlight({ size, box, k, light, inscribed, lastCycle }: LookProps) {
  const c = box / 2;
  const ringR = size / 2 + 1.2 * k;
  const legendR = size / 2 + 11.5 * k;
  const fontSize = legendFontSize(k);

  const { stars, letters } = useMemo(() => {
    if (!inscribed) {
      return {
        stars: STARS.map((star) => ({
          ...pointAt(c, size / 2 + star.out * k, star.angle),
          at: star.angle,
          diameter: star.size * 3.2 * k,
        })),
        letters: null,
      };
    }
    // Three words, each centered between two stars.
    const words = borderLegend(lastCycle);
    const per = 360 / words.length;
    const step = letterDegrees(fontSize, legendR);
    const glyphs = words.flatMap((word, index) => {
      const middle = index * per + per / 2;
      const half = Math.min(per / 2 - 9, (word.length * step) / 2);
      return glyphsOnArc(word, middle - half, middle + half, middle > 90 && middle < 270);
    });
    return {
      stars: words.map((_, index) => ({ ...pointAt(c, legendR, index * per), at: index * per, diameter: 14 * k })),
      letters: {
        base: glyphNodes(glyphs, c, legendR, fontSize, CROWN_GOLD.base, 'b'),
        lit: glyphNodes(glyphs, c, legendR, fontSize, CROWN_GOLD.shine, 'l'),
      },
    };
  }, [inscribed, lastCycle, c, size, k, legendR, fontSize]);

  return (
    <>
      <LitRing box={box} r={ringR} width={2.2 * k} light={light} />
      {letters && (
        <>
          <Svg width={box} height={box} style={StyleSheet.absoluteFill}>
            {letters.base.map((part) => part.node)}
          </Svg>
          <LitSectors box={box} parts={letters.lit} light={light} sharp={4} max={1} />
        </>
      )}
      {stars.map((star, index) => (
        <Star key={index} light={light} at={star.at} x={star.x} y={star.y} size={star.diameter} turn={45} />
      ))}
    </>
  );
}

// A small shape (a star, a facet) that flares as the light passes: it
// brightens, grows and turns by `turn` degrees. `path` is drawn in a
// -1..1 box.
function Star({
  light,
  at,
  x,
  y,
  size,
  turn,
  path = STAR_PATH,
  color = CROWN_GOLD.shine,
  rest = 0.45,
}: {
  light: Light;
  at: number;
  x: number;
  y: number;
  size: number;
  turn: number;
  path?: string;
  color?: string;
  // How visible it is away from the light, 0 to 1.
  rest?: number;
}) {
  const style = useAnimatedStyle(() => {
    const lit = lightOn(at, light.angle.value, 6) * light.strength.value;
    return {
      opacity: rest + (1 - rest) * lit,
      // Drawn twice as big and shrunk (see SUPERSAMPLE), so it is never
      // enlarged past the detail it was drawn with.
      transform: [{ scale: (0.75 + 0.45 * lit) / SUPERSAMPLE }, { rotate: `${lit * turn}deg` }],
    };
  });
  const big = size * SUPERSAMPLE;
  const place = { width: big, height: big, left: x - big / 2, top: y - big / 2 };
  if (light.still) {
    // A plain picture, set as the resting light leaves it.
    const lit = lightOn(at, REST_ANGLE, 6) * STRENGTH;
    return (
      <View
        style={[
          styles.part,
          place,
          {
            opacity: rest + (1 - rest) * lit,
            transform: [{ scale: (0.75 + 0.45 * lit) / SUPERSAMPLE }, { rotate: `${lit * turn}deg` }],
          },
        ]}
      >
        <Svg width={big} height={big} viewBox="-1 -1 2 2">
          <Path d={path} fill={color} />
        </Svg>
      </View>
    );
  }
  return (
    <AnimatedView style={[styles.part, place, style]}>
      <Svg width={big} height={big} viewBox="-1 -1 2 2">
        <Path d={path} fill={color} />
      </Svg>
    </AnimatedView>
  );
}

// ---------- Halo ----------

// A soft gold light around the photo, leaning toward the light, a bright
// fine ring, and a sweep of light gliding around it: a bright head with a
// soft bloom and a long tail fading to nothing, like a reflection running
// along polished metal.
const SWEEP_DEGREES = 90;
const SWEEP_LAYERS = 24;
function goldGlow(strength: number) {
  return `radial-gradient(circle closest-side, rgba(244, 212, 124, 0) 58%, rgba(244, 212, 124, ${0.7 * strength}) 63%, rgba(221, 176, 74, ${0.25 * strength}) 78%, rgba(221, 176, 74, 0) 100%)`;
}

function Halo({ size, box, k, light, glow }: LookProps) {
  const c = box / 2;
  const r = size / 2 + 0.75 * k;
  const glowStyle = useAnimatedStyle(() => {
    const radians = ((light.angle.value - 90) * Math.PI) / 180;
    const lean = 3 * k * light.strength.value;
    return { transform: [{ translateX: Math.cos(radians) * lean }, { translateY: Math.sin(radians) * lean }] };
  });
  const sweepStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${light.angle.value}deg` }] }));
  const id = `halo${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  // The sweep is drawn with its head at the top of the ring and its tail
  // behind it; the layer turns to the light. The tail is many faint arcs
  // that all end at the head and start further and further back, so they
  // pile up into one smooth fade with no visible steps.
  const head = pointAt(c, r, 0);
  const sweep = Array.from({ length: SWEEP_LAYERS }, (_, index) => {
    const start = pointAt(c, r, -SWEEP_DEGREES * (1 - index / SWEEP_LAYERS));
    return `M${start.x.toFixed(2)} ${start.y.toFixed(2)} A${r} ${r} 0 0 1 ${head.x.toFixed(2)} ${head.y.toFixed(2)}`;
  });
  return (
    <>
      <AnimatedView style={[StyleSheet.absoluteFill, glowStyle, { experimental_backgroundImage: goldGlow(glow) }]} />
      <Svg width={box} height={box} style={StyleSheet.absoluteFill}>
        <Circle cx={c} cy={c} r={r} stroke={CROWN_GOLD.shine} strokeWidth={1.4 * k} fill="none" />
      </Svg>
      <AnimatedView style={[StyleSheet.absoluteFill, sweepStyle]}>
        <SharpSvg box={box} sample={light.sample}>
          <Defs>
            <RadialGradient id={id} cx={head.x} cy={head.y} r={6 * k} gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.9} />
              <Stop offset="0.35" stopColor={CROWN_GOLD.shine} stopOpacity={0.45} />
              <Stop offset="1" stopColor={CROWN_GOLD.shine} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          {sweep.map((d, index) => (
            <Path key={index} d={d} stroke="#FFFFFF" strokeOpacity={0.12} strokeWidth={1.8 * k} fill="none" />
          ))}
          <Circle cx={head.x} cy={head.y} r={6 * k} fill={`url(#${id})`} />
        </SharpSvg>
      </AnimatedView>
    </>
  );
}

// ---------- Laurel ----------

// Polished gold laurel branches rising up both sides from beneath the
// photo, on a fine gold ring. The leaves nearest the light shine.
function Laurel({ size, box, k, light }: LookProps) {
  const c = box / 2;
  const parts = useMemo(() => {
    const r = size / 2 + 7 * k; // the branches' stem, just outside the photo
    const reach = 160; // how far up the branches go, in degrees from the bottom
    const perSide = 9;
    const stems: ReactNode[] = [];
    const leaves: ReactNode[] = [];
    const lit: LitPart[] = [];
    for (const side of [-1, 1]) {
      // `fromBottom` degrees up from the bottom of the circle, on this side.
      const at = (fromBottom: number) => 180 + side * fromBottom;
      let stem = '';
      for (let a = 10; a <= reach; a += 4) {
        const point = pointAt(c, r, at(a));
        stem += `${a === 10 ? 'M' : 'L'}${point.x.toFixed(2)} ${point.y.toFixed(2)} `;
      }
      stems.push(<Path key={`stem${side}`} d={stem} stroke="url(#laurelGold)" strokeWidth={1.2 * k} fill="none" />);
      for (let leaf = 0; leaf < perSide; leaf++) {
        const fromBottom = 18 + leaf * ((reach - 22) / (perSide - 1));
        const point = pointAt(c, r, at(fromBottom));
        // The direction the stem runs here (up the branch), so leaves grow
        // out on both sides of it, angled 35 degrees off it.
        const along = at(fromBottom) + 90 * side;
        const scale = 1 - leaf * 0.05;
        for (const out of [1, -1]) {
          const turn = along + out * 35 * side;
          const shape = {
            cx: 0,
            cy: -5 * k,
            rx: 2.7 * k * scale,
            ry: 6.6 * k * scale,
            transform: `translate(${point.x.toFixed(2)} ${point.y.toFixed(2)}) rotate(${turn.toFixed(1)})`,
          };
          const key = `${side}-${leaf}-${out}`;
          leaves.push(<Ellipse key={key} {...shape} fill="url(#laurelGold)" />);
          lit.push({ at: at(fromBottom), node: <Ellipse key={key} {...shape} fill={CROWN_GOLD.shine} /> });
        }
      }
    }
    return { stems, leaves, lit };
  }, [c, size, k]);

  return (
    <>
      <LitRing box={box} r={size / 2 + 0.6 * k} width={1 * k} light={light} />
      <Svg width={box} height={box} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id="laurelGold" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={CROWN_GOLD.light} />
            <Stop offset="0.45" stopColor={CROWN_GOLD.base} />
            <Stop offset="1" stopColor={CROWN_GOLD.deep} />
          </LinearGradient>
        </Defs>
        {parts.stems}
        {parts.leaves}
      </Svg>
      <LitSectors box={box} parts={parts.lit} light={light} sharp={10} max={0.9} />
    </>
  );
}

// ---------- Spectrum ----------

// A ring of the day colors of the cycle just finished, glazed like
// enamel: a white glint sits where the light is. It changes every cycle.
function Spectrum({ size, box, k, light, lastCycle, glow }: LookProps) {
  const c = box / 2;
  const r = size / 2 + 2.2 * k;
  const colors = useMemo(() => cycleColors(lastCycle), [lastCycle]);
  const ring = (radius: number, width: number, opacity: number) => {
    const circumference = 2 * Math.PI * radius;
    const segment = circumference / colors.length;
    // Each color is one arc of the circle, drawn by showing only a
    // segment-long dash of a full circle and shifting where it starts.
    return colors.map((hex, index) => (
      <Circle
        key={`${radius}-${index}`}
        cx={c}
        cy={c}
        r={radius}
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
  return (
    <>
      <Svg width={box} height={box} style={StyleSheet.absoluteFill}>
        {ring(size / 2 + 6 * k, 12 * k, 0.22 * glow)}
        {ring(r, 4 * k, 1)}
      </Svg>
      <LitRing box={box} r={r} width={4 * k} light={light} metal={null} />
    </>
  );
}

// ---------- Gold ----------

// For a Gold medal: a broad ring in the Gold medal's own warm metal, with
// a finer ring just outside it and a milled edge of short ticks between
// them, like the rim of a coin. The ticks nearest the light catch it.
const GOLD_TICKS = 48;

function GoldMedal({ size, box, k, light }: LookProps) {
  const c = box / 2;
  const inner = size / 2 + 2 * k;
  const outer = size / 2 + 8.5 * k;
  const ticks = useMemo(() => {
    const base: ReactNode[] = [];
    const lit: LitPart[] = [];
    for (let index = 0; index < GOLD_TICKS; index++) {
      const at = (index * 360) / GOLD_TICKS;
      const from = pointAt(c, inner + 2.6 * k, at);
      const to = pointAt(c, outer - 1.6 * k, at);
      const d = `M${from.x.toFixed(2)} ${from.y.toFixed(2)} L${to.x.toFixed(2)} ${to.y.toFixed(2)}`;
      base.push(<Path key={index} d={d} stroke={MEDAL_GOLD.deep} strokeWidth={0.9 * k} strokeLinecap="round" />);
      lit.push({
        at,
        node: <Path key={index} d={d} stroke={MEDAL_GOLD.shine} strokeWidth={0.9 * k} strokeLinecap="round" />,
      });
    }
    return { base, lit };
  }, [c, inner, outer, k]);
  return (
    <>
      <LitRing box={box} r={inner} width={3 * k} light={light} metal={MEDAL_GOLD} />
      <Svg width={box} height={box} style={StyleSheet.absoluteFill}>
        {ticks.base}
      </Svg>
      <LitSectors box={box} parts={ticks.lit} light={light} sharp={8} max={1} />
      <LitRing box={box} r={outer} width={1.2 * k} light={light} metal={MEDAL_GOLD} />
    </>
  );
}

// ---------- Diamond ----------

// For a Diamond medal: a fine ring of icy metal in the Diamond medal's
// color, set with eight cut stones. Each stone is drawn with its facets
// and sparkles white as the light reaches it.
const DIAMOND_STONES = 8;
// A cut stone seen from above, in a -1..1 box: its outline (a rhombus)...
const STONE_PATH = 'M0 -1 L0.72 0 L0 1 L-0.72 0 Z';
// ...and the white sparkle drawn over it when lit.
const SPARKLE_PATH = 'M0 -1 Q0.1 -0.1 0.8 0 Q0.1 0.1 0 1 Q-0.1 0.1 -0.8 0 Q-0.1 -0.1 0 -1 Z';

function Diamond({ size, box, k, light }: LookProps) {
  const c = box / 2;
  const ringR = size / 2 + 1.6 * k;
  const stoneR = size / 2 + 6.5 * k;
  const stones = useMemo(
    () =>
      Array.from({ length: DIAMOND_STONES }, (_, index) => {
        const at = (index * 360) / DIAMOND_STONES + 360 / DIAMOND_STONES / 2;
        return { at, ...pointAt(c, stoneR, at) };
      }),
    [c, stoneR]
  );
  const id = `stone${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const stoneSize = 5.2 * k;
  return (
    <>
      <LitRing box={box} r={ringR} width={1.8 * k} light={light} metal={DIAMOND_ICE} />
      <Svg width={box} height={box} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={DIAMOND_ICE.shine} />
            <Stop offset="0.45" stopColor={DIAMOND_ICE.base} />
            <Stop offset="1" stopColor={DIAMOND_ICE.deep} />
          </LinearGradient>
        </Defs>
        {stones.map((stone, index) => {
          const half = stoneSize / 2;
          // The stone, pointing out from the photo, with a line down its
          // middle for the facet edge.
          const transform = `translate(${stone.x.toFixed(2)} ${stone.y.toFixed(2)}) rotate(${stone.at.toFixed(1)}) scale(${half.toFixed(3)})`;
          return (
            <Path
              key={index}
              d={`${STONE_PATH} M0 -1 L0 1`}
              transform={transform}
              fill={`url(#${id})`}
              stroke={DIAMOND_ICE.light}
              strokeWidth={0.12}
            />
          );
        })}
      </Svg>
      {stones.map((stone, index) => (
        <Star
          key={index}
          light={light}
          at={stone.at}
          x={stone.x}
          y={stone.y}
          size={stoneSize * 2}
          turn={30}
          path={SPARKLE_PATH}
          color="#FFFFFF"
          rest={0}
        />
      ))}
    </>
  );
}

// ---------- Creator ----------

// For the two people who made Gamut: the bezel of a measuring instrument.
// - A ring of black chrome (the only border with no metal color, like the
//   app's own monochrome frame) and fine white calibration ticks that
//   light up as the light passes.
// - The dial reads today's color: hue runs 0 to 360 degrees round it (0 at
//   the top, clockwise), and a notch in today's target color marks today's
//   hue, glowing as the light passes over it.
// - One red dot, the app's signal red, rides the ring with the light.
// - Large avatars carry the serial along the bottom (CREATOR · 001 for
//   Hadrien, · 002 for Faith), and the largest 0, 90 and 270 at the
//   dial's quarters.
// - On the profile sheet's big photo it calibrates as it appears: the
//   ticks come on one by one around the dial, then the dot settles in.
const CREATOR_CHROME: Metal = {
  shine: '#FFFFFF',
  light: '#A3A3A3',
  base: '#3A3A3A',
  deep: '#161616',
  shadow: '#050505',
};
const SIGNAL_RED = '#D71921';
// Calibration: how long the ticks take to come on all the way round.
const CALIBRATE_MS = 1100;
const CALIBRATE_GROUPS = 12;
const DIAL_MARKS = [0, 90, 270];
const CREATOR_WORD = 'CREATOR';
// The gap between CREATOR and the serial, in letter widths, with a small
// dot at its middle.
const SERIAL_GAP = 2.4;
// The quarter marks only from this size (the profile sheet's photo):
// smaller, they are too fine to read.
const DIAL_MARKS_MIN_SIZE = 120;

function Creator({ size, box, k, light, inscribed, serial, calibrate }: LookProps) {
  const c = box / 2;
  const ringR = size / 2 + 1.6 * k;
  const tickFrom = size / 2 + 4.6 * k;
  const tickLong = 5 * k;
  const legendR = size / 2 + 8.4 * k;
  const fontSize = legendFontSize(k);
  const today = getDailyTargetForKey(todayKey());

  const drawing = useMemo(() => {
    // The inscription, and the arc at the bottom the ticks leave for it:
    // CREATOR, a gap with a small dot in it, and the serial, read left to
    // right along the bottom.
    const step = letterDegrees(fontSize, legendR);
    const number = serial ? String(serial).padStart(3, '0') : null;
    const half = ((CREATOR_WORD.length + (number ? SERIAL_GAP + number.length : 0)) * step) / 2;
    const gap = inscribed ? half + 5 : 0;

    // Ticks, kept with their angle so calibration can bring them on in turn.
    const count = size >= 60 ? 60 : 36;
    const major = count / 12;
    const ticks: LitPart[] = [];
    const litTicks: LitPart[] = [];
    for (let index = 0; index < count; index++) {
      const at = (index * 360) / count;
      if (inscribed && Math.abs(at - 180) < gap) continue;
      const long = index % major === 0;
      const from = pointAt(c, tickFrom, at);
      const to = pointAt(c, tickFrom + (long ? tickLong : 2.6 * k), at);
      const d = `M${from.x.toFixed(2)} ${from.y.toFixed(2)} L${to.x.toFixed(2)} ${to.y.toFixed(2)}`;
      const width = Math.max(0.5, (long ? 1 : 0.6) * k);
      ticks.push({
        at,
        node: <Path key={`t${index}`} d={d} stroke="#FFFFFF" strokeOpacity={long ? 0.55 : 0.3} strokeWidth={width} />,
      });
      litTicks.push({ at, node: <Path key={`l${index}`} d={d} stroke="#FFFFFF" strokeWidth={width} /> });
    }

    // Today's hue: a notch across the ring, out through the ticks. On days
    // whose hue lands under the inscription it stays a short nub across the
    // ring, inside the letters (which begin about 6 pt out on an 84 pt
    // avatar, the nub ends about 4 pt out), and its glow stays narrow, so
    // the two never touch whatever the day's color.
    const hue = today.hue;
    const throughTicks = !(inscribed && Math.abs(hue - 180) < gap + 3);
    const notchFrom = pointAt(c, size / 2 + 0.3 * k, hue);
    const notchTo = pointAt(c, throughTicks ? tickFrom + tickLong : ringR + 1.6 * k, hue);
    const notchD = `M${notchFrom.x.toFixed(2)} ${notchFrom.y.toFixed(2)} L${notchTo.x.toFixed(2)} ${notchTo.y.toFixed(2)}`;
    const notchWidth = Math.max(1.4, 2 * k);
    const notch: LitPart = {
      at: hue,
      node: <Path key="n" d={notchD} stroke={today.hex} strokeWidth={notchWidth} strokeLinecap="round" />,
    };
    const notchGlow: LitPart = {
      at: hue,
      node: (
        <Path
          key="ng"
          d={notchD}
          stroke={today.hex}
          strokeOpacity={0.45}
          strokeWidth={notchWidth * (throughTicks ? 3.2 : 1.8)}
          strokeLinecap="round"
        />
      ),
    };

    // The serial on large avatars, and the dial's quarter marks on the
    // largest.
    // Read left to right along the bottom, so CREATOR takes the higher
    // angles (the left side) and the serial the lower ones.
    const glyphs = !inscribed
      ? []
      : number
        ? [
            ...glyphsOnArc(CREATOR_WORD, 180 + half - CREATOR_WORD.length * step, 180 + half, true),
            ...glyphsOnArc(number, 180 - half, 180 - half + number.length * step, true),
          ]
        : glyphsOnArc(CREATOR_WORD, 180 - half, 180 + half, true);
    const separatorAt = 180 - half + ((number?.length ?? 0) + SERIAL_GAP / 2) * step;
    const separator = pointAt(c, legendR, separatorAt);
    const separatorDot = (fill: string, key: string): LitPart => ({
      at: separatorAt,
      node: <Circle key={key} cx={separator.x} cy={separator.y} r={Math.max(0.6, fontSize * 0.11)} fill={fill} />,
    });
    const markSize = fontSize * 0.78;
    const marks =
      size >= DIAL_MARKS_MIN_SIZE
        ? DIAL_MARKS.map((at) => {
            const { x, y } = pointAt(c, tickFrom + tickLong + markSize * 0.95, at);
            return (
              <SvgText
                key={`m${at}`}
                x={x}
                y={y}
                dy={markSize * 0.36}
                fontSize={markSize}
                fontFamily="SpaceMono_400Regular"
                textAnchor="middle"
                fill="#8A8A8A"
              >
                {at}
              </SvgText>
            );
          })
        : [];
    return {
      ticks,
      litTicks,
      notch,
      notchGlow,
      marks,
      letters: [
        ...glyphNodes(glyphs, c, legendR, fontSize, '#B5B5B5', 'b'),
        ...(inscribed && number ? [separatorDot('#8A8A8A', 'bs')] : []),
      ],
      litLetters: [
        ...glyphNodes(glyphs, c, legendR, fontSize, '#FFFFFF', 'l'),
        ...(inscribed && number ? [separatorDot('#FFFFFF', 'ls')] : []),
      ],
    };
  }, [size, inscribed, serial, c, ringR, tickFrom, tickLong, legendR, fontSize, k, today.hue, today.hex]);

  // Calibration, once, when asked for (the big photo) and motion is on.
  const reducedMotion = useReducedMotion();
  const [calibrating, setCalibrating] = useState(calibrate && !light.still);
  const sweep = useSharedValue(0);
  useEffect(() => {
    if (!calibrating) return;
    if (reducedMotion) {
      setCalibrating(false);
      return;
    }
    sweep.value = withTiming(1, { duration: CALIBRATE_MS, easing: Easing.out(Easing.cubic) });
    const timer = setTimeout(() => setCalibrating(false), CALIBRATE_MS + 60);
    return () => clearTimeout(timer);
  }, [calibrating, reducedMotion, sweep]);

  const ring = <LitRing box={box} r={ringR} width={2.4 * k} light={light} metal={CREATOR_CHROME} />;
  const dot = <SignalDot box={box} r={ringR} k={k} light={light} />;

  if (calibrating) {
    // The ticks and the notch, in twelve wedges that come on in turn from
    // the top, clockwise; then the words, then the dot.
    const wedges: ReactNode[][] = Array.from({ length: CALIBRATE_GROUPS }, () => []);
    for (const part of [...drawing.ticks, drawing.notch]) {
      wedges[Math.floor((((part.at % 360) + 360) % 360) / (360 / CALIBRATE_GROUPS))].push(part.node);
    }
    return (
      <>
        {ring}
        {wedges.map((nodes, index) => (
          <CalibrationStep
            key={index}
            box={box}
            sweep={sweep}
            from={index / (CALIBRATE_GROUPS + 2)}
            to={(index + 2) / (CALIBRATE_GROUPS + 2)}
          >
            {nodes}
          </CalibrationStep>
        ))}
        <CalibrationStep box={box} sweep={sweep} from={0.6} to={0.9}>
          {drawing.letters.map((part) => part.node)}
          {drawing.marks}
        </CalibrationStep>
        <CalibrationFade sweep={sweep} from={0.85} to={1}>
          {dot}
        </CalibrationFade>
      </>
    );
  }

  return (
    <>
      {ring}
      <Svg width={box} height={box} style={StyleSheet.absoluteFill}>
        {drawing.ticks.map((part) => part.node)}
        {drawing.notch.node}
        {drawing.letters.map((part) => part.node)}
        {drawing.marks}
      </Svg>
      <LitSectors box={box} parts={drawing.litTicks} light={light} sharp={6} max={1} />
      <LitSectors box={box} parts={[drawing.notchGlow]} light={light} sharp={10} max={1} />
      {drawing.letters.length > 0 && (
        <LitSectors box={box} parts={drawing.litLetters} light={light} sharp={4} max={1} />
      )}
      {dot}
    </>
  );
}

// A part of the Creator dial that comes on as calibration passes it:
// invisible until `sweep` reaches `from`, fully on at `to`.
function CalibrationStep({
  box,
  sweep,
  from,
  to,
  children,
}: {
  box: number;
  sweep: SharedValue<number>;
  from: number;
  to: number;
  children: ReactNode;
}) {
  return (
    <CalibrationFade sweep={sweep} from={from} to={to}>
      <Svg width={box} height={box} style={StyleSheet.absoluteFill}>
        {children}
      </Svg>
    </CalibrationFade>
  );
}

function CalibrationFade({
  sweep,
  from,
  to,
  children,
}: {
  sweep: SharedValue<number>;
  from: number;
  to: number;
  children: ReactNode;
}) {
  const style = useAnimatedStyle(() => ({
    opacity: Math.min(1, Math.max(0, (sweep.value - from) / (to - from))),
  }));
  return <AnimatedView style={[StyleSheet.absoluteFill, style]}>{children}</AnimatedView>;
}

// The red dot riding the ring at the light, with a soft red glow.
function SignalDot({ box, r, k, light }: { box: number; r: number; k: number; light: Light }) {
  const turnStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${light.angle.value}deg` }] }));
  const dot = Math.max(3, 3.4 * k);
  const glow = dot * 2.6;
  const c = box / 2;
  const parts = (
    <>
      <View
        style={[
          styles.part,
          {
            width: glow,
            height: glow,
            borderRadius: glow / 2,
            left: c - glow / 2,
            top: c - r - glow / 2,
            backgroundColor: SIGNAL_RED,
            opacity: 0.22,
          },
        ]}
      />
      <View
        style={[
          styles.part,
          {
            width: dot,
            height: dot,
            borderRadius: dot / 2,
            left: c - dot / 2,
            top: c - r - dot / 2,
            backgroundColor: SIGNAL_RED,
          },
        ]}
      />
    </>
  );
  if (light.still) {
    return <View style={[StyleSheet.absoluteFill, { transform: [{ rotate: `${REST_ANGLE}deg` }] }]}>{parts}</View>;
  }
  return <AnimatedView style={[StyleSheet.absoluteFill, turnStyle]}>{parts}</AnimatedView>;
}

// ---------- The big crown ----------

// The big crown of the cycle results moment. `draw` goes 0 to 1 as its
// outline draws itself; `fill` goes 0 to 1 as the gold fills it in. The
// gold is drawn once and only faded in (a moving light inside it made the
// drawing repaint every frame, which stuttered the confetti).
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
          stroke={CROWN_GOLD.light}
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
  part: {
    position: 'absolute',
  },
});
