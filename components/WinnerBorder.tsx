import { useId, useMemo, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  SensorType,
  useAnimatedProps,
  useAnimatedReaction,
  useAnimatedSensor,
  useAnimatedStyle,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, {
  Circle,
  Defs,
  Ellipse,
  LinearGradient,
  Path,
  RadialGradient,
  Stop,
  Text as SvgText,
} from 'react-native-svg';

import { useReducedMotion } from '../hooks/useReducedMotion';
import { borderLegend, cycleColors, type WinnerBorderId } from '../lib/winnerBorders';

// The cycle winner's victory borders (see
// docs/superpowers/specs/2026-12-17-cycle-winner-crown-design.md and the
// mockup docs/mockups/border-metal.html).
//
// Each border is polished metal lit by a light that stays put in the room:
// the phone's tilt sensor says where "up" is, so as you tilt the phone the
// shine slides around the ring, over the stars, leaves or colors. Large
// avatars (profiles, the picker) also carry an inscription of the win,
// like the edge of a coin: WINNER, the cycle, its dates.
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
// The far side of a lit ring, away from the light.
const GOLD_SHADOW = '#6E4E12';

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
export const WINNER_BORDER_PAD_RATIO = 0.32;
const PAD_RATIO = WINNER_BORDER_PAD_RATIO;

// Avatars at least this big carry the inscription; smaller ones (the
// leaderboard's rows) keep the metal and the light, without letters.
const INSCRIBED_MIN_SIZE = 80;

// The crown outline of the big crown in the cycle results moment, in a
// 74 x 56 box.
export const CROWN_PATH = 'M6 46 L4 14 L22 28 L37 6 L52 28 L70 14 L68 46 Z';
const CROWN_BASE_PATH = 'M8 52 H66';

const AnimatedView = Animated.View;
const AnimatedPath = Animated.createAnimatedComponent(Path);

type WinnerBorderProps = {
  border: WinnerBorderId;
  // The avatar's diameter in points.
  size: number;
  // The cycle that was won, for Spectrum's colors and the inscription.
  wonCycle: number;
};

export function WinnerBorder({ border, size, wonCycle }: WinnerBorderProps) {
  const pad = Math.round(size * PAD_RATIO);
  const box = size + pad * 2;
  const light = useTiltLight();
  const look: LookProps = {
    size,
    box,
    k: size / 84,
    light,
    inscribed: size >= INSCRIBED_MIN_SIZE,
    wonCycle,
    // Glows are softer on small avatars (the leaderboard's rows), where a
    // full-strength glow would spill onto the rows around it.
    glow: size < 60 ? 0.55 : 1,
  };
  return (
    <View pointerEvents="none" style={[styles.layer, { width: box, height: box, left: -pad, top: -pad }]}>
      {border === 'starlight' && <Starlight {...look} />}
      {border === 'halo' && <Halo {...look} />}
      {border === 'laurel' && <Laurel {...look} />}
      {border === 'spectrum' && <Spectrum {...look} />}
    </View>
  );
}

// ---------- The light ----------

type Light = {
  // Where the light is, in degrees around the avatar: 0 is the top, 90
  // the right side, and so on clockwise.
  angle: SharedValue<number>;
  // How strong the shine is, 0 to 1: full with the phone upright, softer
  // with it lying flat (when the light has no clear side).
  strength: SharedValue<number>;
};

// The light when the phone isn't saying (Reduce Motion, or before the
// sensor's first reading): from the upper left, like the ambient glow.
const REST_ANGLE = -35;
const REST_STRENGTH = 0.7;
// The shine moves twice as far around the ring as the phone turns, so a
// small tilt of the hand is enough to see it travel.
const LIGHT_GAIN = 2;

// Where the light is, from the phone's tilt. Gravity tells which way is
// down across the screen; the light is on the opposite side, so it stays
// put in the room while the phone moves under it. Still with Reduce Motion.
function useTiltLight(): Light {
  const reducedMotion = useReducedMotion();
  const sensor = useAnimatedSensor(SensorType.GRAVITY);
  const angle = useSharedValue(REST_ANGLE);
  const strength = useSharedValue(REST_STRENGTH);
  // Gravity across the screen, smoothed so the light glides instead of
  // trembling with the hand. Upright, it points straight down (y = -1).
  const downX = useSharedValue(0);
  const downY = useSharedValue(-1);
  useAnimatedReaction(
    () => sensor.sensor.value,
    (gravity) => {
      if (reducedMotion) {
        angle.value = REST_ANGLE;
        strength.value = REST_STRENGTH;
        return;
      }
      const length = Math.hypot(gravity.x, gravity.y, gravity.z);
      // No reading yet.
      if (length < 0.001) return;
      downX.value += (gravity.x / length - downX.value) * 0.2;
      downY.value += (gravity.y / length - downY.value) * 0.2;
      const raw = (Math.atan2(-downX.value, -downY.value) * 180) / Math.PI;
      angle.value = raw * LIGHT_GAIN;
      strength.value = Math.min(1, 0.35 + 0.75 * Math.hypot(downX.value, downY.value));
    },
    [reducedMotion]
  );
  return { angle, strength };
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
  inscribed: boolean;
  wonCycle: number;
  // How strong the glows are, 0 to 1.
  glow: number;
};

// A point on a circle around the avatar's center, `angle` degrees
// clockwise from the top.
function pointAt(c: number, r: number, angle: number) {
  const radians = ((angle - 90) * Math.PI) / 180;
  return { x: c + r * Math.cos(radians), y: c + r * Math.sin(radians) };
}

// ---------- Shared parts ----------

// A ring of polished gold whose shine faces the light. The ring is drawn
// lit from the top (bright there, through gold, to shadow at the bottom)
// and the whole drawing turns to the light's angle: on a circle, turning
// only moves where the shine is.
function LitRing({
  box,
  r,
  width,
  light,
  metal = true,
}: {
  box: number;
  r: number;
  width: number;
  light: Light;
  // False for a ring of another material (Spectrum's colors), which only
  // gets the white glint.
  metal?: boolean;
}) {
  const c = box / 2;
  const turnStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${light.angle.value}deg` }] }));
  const glintStyle = useAnimatedStyle(() => ({
    opacity: 0.35 + 0.65 * light.strength.value,
    transform: [{ rotate: `${light.angle.value}deg` }],
  }));
  // Gradient ids must be unique per drawing on the screen.
  const id = `ring${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <>
      {metal && (
        <AnimatedView style={[StyleSheet.absoluteFill, turnStyle]}>
          <Svg width={box} height={box}>
            <Defs>
              <RadialGradient id={id} cx={c} cy={c - r} r={box * 0.62} gradientUnits="userSpaceOnUse">
                <Stop offset="0" stopColor={CROWN_GOLD.shine} />
                <Stop offset="0.22" stopColor={CROWN_GOLD.light} />
                <Stop offset="0.5" stopColor={CROWN_GOLD.base} />
                <Stop offset="0.8" stopColor={CROWN_GOLD.deep} />
                <Stop offset="1" stopColor={GOLD_SHADOW} />
              </RadialGradient>
            </Defs>
            <Circle cx={c} cy={c} r={r} stroke={`url(#${id})`} strokeWidth={width} fill="none" />
          </Svg>
        </AnimatedView>
      )}
      <AnimatedView style={[StyleSheet.absoluteFill, glintStyle]}>
        <Svg width={box} height={box}>
          <Defs>
            <RadialGradient id={`${id}g`} cx={c} cy={c - r} r={box * 0.2} gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor="#FFFFFF" stopOpacity={1} />
              <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx={c} cy={c} r={r} stroke={`url(#${id}g)`} strokeWidth={width} fill="none" />
        </Svg>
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
  return Math.max(5.5, 6.2 * k);
}

// ---------- Starlight ----------

// A fine ring of polished gold with four-point stars around it. The stars
// nearest the light flare and turn a little. With the inscription, three
// stars become the separators between its words.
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

function Starlight({ size, box, k, light, inscribed, wonCycle }: LookProps) {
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
    const words = borderLegend(wonCycle);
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
  }, [inscribed, wonCycle, c, size, k, legendR, fontSize]);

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
        <Star key={index} light={light} at={star.at} x={star.x} y={star.y} size={star.diameter} />
      ))}
    </>
  );
}

function Star({ light, at, x, y, size }: { light: Light; at: number; x: number; y: number; size: number }) {
  const style = useAnimatedStyle(() => {
    const lit = lightOn(at, light.angle.value, 6) * light.strength.value;
    return {
      opacity: 0.45 + 0.55 * lit,
      transform: [{ scale: 0.75 + 0.45 * lit }, { rotate: `${lit * 45}deg` }],
    };
  });
  return (
    <AnimatedView style={[styles.part, { width: size, height: size, left: x - size / 2, top: y - size / 2 }, style]}>
      <Svg width={size} height={size} viewBox="-1 -1 2 2">
        <Path d={STAR_PATH} fill={CROWN_GOLD.shine} />
      </Svg>
    </AnimatedView>
  );
}

// ---------- Halo ----------

// A soft gold light around the photo, leaning toward the light, a bright
// fine ring, and a point of light (with its trail) that sits where the
// light is. The inscription is written faintly, like letters of light.
function goldGlow(strength: number) {
  return `radial-gradient(circle closest-side, rgba(244, 212, 124, 0) 58%, rgba(244, 212, 124, ${0.7 * strength}) 63%, rgba(221, 176, 74, ${0.25 * strength}) 78%, rgba(221, 176, 74, 0) 100%)`;
}

function Halo({ size, box, k, light, inscribed, wonCycle, glow }: LookProps) {
  const c = box / 2;
  const r = size / 2 + 0.75 * k;
  const legendR = size / 2 + 10 * k;
  const fontSize = legendFontSize(k);
  const glowStyle = useAnimatedStyle(() => {
    const radians = ((light.angle.value - 90) * Math.PI) / 180;
    const lean = 3 * k * light.strength.value;
    return { transform: [{ translateX: Math.cos(radians) * lean }, { translateY: Math.sin(radians) * lean }] };
  });
  const pointStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${light.angle.value}deg` }] }));
  // The point at the top of the ring and its trail behind it; the layer
  // turns to the light.
  const trail = [0, 5, 10, 15, 20, 25].map((degrees, index) => ({ ...pointAt(c, r, -degrees), index }));
  const letters = useMemo(() => {
    if (!inscribed) return null;
    const glyphs = glyphsOnArc(`${borderLegend(wonCycle).join(' · ')} · `, 0, 360);
    return {
      base: glyphNodes(glyphs, c, legendR, fontSize, 'rgba(255, 243, 196, 0.5)', 'b'),
      lit: glyphNodes(glyphs, c, legendR, fontSize, CROWN_GOLD.shine, 'l'),
    };
  }, [inscribed, wonCycle, c, legendR, fontSize]);
  return (
    <>
      <AnimatedView style={[StyleSheet.absoluteFill, glowStyle, { experimental_backgroundImage: goldGlow(glow) }]} />
      <Svg width={box} height={box} style={StyleSheet.absoluteFill}>
        <Circle cx={c} cy={c} r={r} stroke={CROWN_GOLD.shine} strokeWidth={1.4 * k} fill="none" />
        {letters?.base.map((part) => part.node)}
      </Svg>
      {letters && <LitSectors box={box} parts={letters.lit} light={light} sharp={4} max={0.7} />}
      <AnimatedView style={[StyleSheet.absoluteFill, pointStyle]}>
        <Svg width={box} height={box}>
          {trail.map((point) => (
            <Circle
              key={point.index}
              cx={point.x}
              cy={point.y}
              r={(2.8 - point.index * 0.38) * k}
              fill="#FFFFFF"
              opacity={1 - point.index * 0.16}
            />
          ))}
        </Svg>
      </AnimatedView>
    </>
  );
}

// ---------- Laurel ----------

// Polished gold laurel branches rising up both sides from beneath the
// photo, on a fine gold ring. The leaves nearest the light shine. With the
// inscription, the branches stop lower and "CYCLE N · WINNER" runs across
// the open top.
function Laurel({ size, box, k, light, inscribed, wonCycle }: LookProps) {
  const c = box / 2;
  const fontSize = legendFontSize(k);
  const parts = useMemo(() => {
    const r = size / 2 + 7 * k; // the branches' stem, just outside the photo
    const reach = inscribed ? 118 : 160; // how far up the branches go, in degrees from the bottom
    const perSide = inscribed ? 7 : 9;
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
    let letters: { base: LitPart[]; lit: LitPart[] } | null = null;
    if (inscribed) {
      const [winner, cycleWord] = borderLegend(wonCycle);
      const text = `${cycleWord} · ${winner}`;
      const legendR = size / 2 + 12 * k;
      const half = Math.min(52, (text.length * letterDegrees(fontSize, legendR)) / 2);
      const glyphs = glyphsOnArc(text, -half, half);
      letters = {
        base: glyphNodes(glyphs, c, legendR, fontSize, CROWN_GOLD.base, 'b'),
        lit: glyphNodes(glyphs, c, legendR, fontSize, CROWN_GOLD.shine, 'l'),
      };
    }
    return { stems, leaves, lit, letters };
  }, [inscribed, wonCycle, c, size, k, fontSize]);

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
        {parts.letters?.base.map((part) => part.node)}
      </Svg>
      <LitSectors box={box} parts={parts.lit} light={light} sharp={10} max={0.9} />
      {parts.letters && <LitSectors box={box} parts={parts.letters.lit} light={light} sharp={4} max={1} />}
    </>
  );
}

// ---------- Spectrum ----------

// A ring of the day colors of the cycle that was won, glazed like enamel:
// a white glint sits where the light is. Each letter of the inscription
// takes the color of the day under it.
function Spectrum({ size, box, k, light, inscribed, wonCycle, glow }: LookProps) {
  const c = box / 2;
  const r = size / 2 + 2.2 * k;
  const legendR = size / 2 + 11 * k;
  const fontSize = legendFontSize(k);
  const colors = useMemo(() => cycleColors(wonCycle), [wonCycle]);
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
  const letters = useMemo(() => {
    if (!inscribed) return null;
    const glyphs = glyphsOnArc(`${borderLegend(wonCycle).join(' · ')} · `, 0, 360);
    const colorAt = (glyph: Glyph) => colors[Math.floor((((glyph.at % 360) + 360) % 360) / (360 / colors.length))];
    return {
      base: glyphNodes(glyphs, c, legendR, fontSize, colorAt, 'b'),
      lit: glyphNodes(glyphs, c, legendR, fontSize, '#FFFFFF', 'l'),
    };
  }, [inscribed, wonCycle, colors, c, legendR, fontSize]);
  return (
    <>
      <Svg width={box} height={box} style={StyleSheet.absoluteFill}>
        {ring(size / 2 + 6 * k, 12 * k, 0.22 * glow)}
        {ring(r, 4 * k, 1)}
        {letters?.base.map((part) => part.node)}
      </Svg>
      <LitRing box={box} r={r} width={4 * k} light={light} metal={false} />
      {letters && <LitSectors box={box} parts={letters.lit} light={light} sharp={4} max={0.6} />}
    </>
  );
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
