import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';

import { darkColors, fonts } from '../constants/theme';
import { PASS_THRESHOLD } from '../context/RoundContext';
import { AMBIENT_INTENSITY, withOpacity } from './AmbientBackground';
import { AppStoreBadge } from './AppStoreBadge';
import { SHEEN, TINT } from './GlassSurface';

// The share card's size in points: a 2:3 card, smaller than a Story, so
// it can float on one as a sticker (components/ShareFrames.tsx wraps it
// for Instagram and for the share sheet).
export const SHARE_CARD_WIDTH = 320;
export const SHARE_CARD_HEIGHT = 480;

export type ShareCardProps = {
  hex: string;
  colorName: string;
  // "YYYY-MM-DD", shown as 12.12.26.
  dateKey: string;
  scores: number[];
  // Parallel to scores. Empty for a day pulled from another phone, which
  // has no photos stored on this one: the card then shows a bigger
  // color panel and no photo row.
  photoUris: string[];
  average: number;
  passed: boolean;
  points: number;
  // Called once every photo on the card has loaded (at once when there
  // are none), so the card can be captured without blank photos.
  onReady?: () => void;
};

// One line under the wordmark, so someone who has never heard of Gamut
// understands the card at a glance.
export const SHARE_SLOGAN = 'One color a day. Find it, photograph it, match it.';

// The card's sign-off, next to the App Store badge: nobody types a web
// address off a Story, so the card names the game instead.
export const SHARE_TAGLINE = 'GAMUT · DAILY COLOR HUNT';

// Always in Gamut's dark look, whatever the app's own light or dark
// setting, so every shared card looks the same.
const C = darkColors;

function shortDate(dateKey: string): string {
  const [year, month, day] = dateKey.split('-');
  return `${day}.${month}.${year.slice(2)}`;
}

// The day's color glowing in from the corners, the same three glows as
// the app's background (components/AmbientBackground.tsx).
export function ambientGlow(hex: string): string {
  const i = AMBIENT_INTENSITY.dark;
  const glow = (opacity: number, size: string, at: string) =>
    `radial-gradient(${size} at ${at}, ${withOpacity(hex, opacity)} 0%, ${withOpacity(hex, 0)} 100%)`;
  return [
    glow(i.right, '42% 42%', '100% 42%'),
    glow(i.bottomLeft, '58% 58%', '0% 100%'),
    glow(i.topLeft, '62% 62%', '8% 22%'),
  ].join(', ');
}

// The app's drawn glass in its dark look: a soft diagonal sheen, the
// day's color strongest on the left, and a thin lit edge (the same values
// as components/GlassSurface.tsx). Apple's live glass isn't used here: it
// blurs what is on screen, and can come out blank in a captured image.
function glassImage(hex: string): string {
  const sheen = SHEEN.dark;
  return [
    `linear-gradient(to right, ${withOpacity(hex, TINT.from)}, ${withOpacity(hex, TINT.to)})`,
    `linear-gradient(to bottom right, rgba(255, 255, 255, ${sheen.from}), rgba(255, 255, 255, ${sheen.to}))`,
  ].join(', ');
}

// The card's own glass: a soft diagonal sheen over the whole card, the
// same light as components/GlassSurface.tsx, so its edges catch the light.
const CARD_SHEEN = `linear-gradient(to bottom right, rgba(255, 255, 255, ${SHEEN.dark.from}), rgba(255, 255, 255, ${SHEEN.dark.to}))`;

// The image a player shares: the day's color in a glass panel, the three
// photos with their scores, and the round's score with its verdict and
// points, signed off with the App Store badge. A rounded card with a lit
// edge, drawn at a fixed size so it is the same on every iPhone. It is
// never shown in the app: components/ShareFrames.tsx wraps it (with its
// shadow) and the wrapper is what gets captured.
export function ShareCard({
  hex,
  colorName,
  dateKey,
  scores,
  photoUris,
  average,
  passed,
  points,
  onReady,
}: ShareCardProps) {
  const hasPhotos = photoUris.length > 0;
  // How many photos have finished loading (or failed to: a missing photo
  // must not hold the share up).
  const photosLoaded = useRef(0);
  useEffect(() => {
    if (photoUris.length === 0) onReady?.();
  }, [photoUris.length, onReady]);
  function photoDone() {
    photosLoaded.current += 1;
    if (photosLoaded.current === photoUris.length) onReady?.();
  }
  return (
    <View style={[styles.card, { experimental_backgroundImage: `${CARD_SHEEN}, ${ambientGlow(hex)}` }]}>
      <View style={styles.header}>
        <Text allowFontScaling={false} style={styles.wordmark}>
          GAMUT
        </Text>
        <Text allowFontScaling={false} style={styles.mono}>
          {shortDate(dateKey)}
        </Text>
      </View>
      <Text allowFontScaling={false} style={styles.slogan}>
        {SHARE_SLOGAN}
      </Text>

      {/* Without photos, the color panel takes the photos' space too. */}
      <View style={[styles.glass, !hasPhotos && styles.grow, { experimental_backgroundImage: glassImage(hex) }]}>
        <View style={[styles.swatch, hasPhotos ? styles.swatchWithPhotos : styles.grow, { backgroundColor: hex }]} />
        <View style={styles.caption}>
          <Text allowFontScaling={false} style={styles.colorName} numberOfLines={1}>
            {colorName}
          </Text>
          <Text allowFontScaling={false} style={styles.mono}>
            {hex.toUpperCase()}
          </Text>
        </View>
      </View>

      {hasPhotos && (
        <View style={styles.photoRow}>
          {photoUris.map((uri, index) => (
            <View key={index} style={styles.photoCell}>
              <Image source={{ uri }} style={styles.photo} onLoadEnd={photoDone} />
              <Text allowFontScaling={false} style={[styles.mono, styles.photoScore]}>
                {scores[index] ?? 0}
              </Text>
              {/* A thin meter as long as the score, in the day's color when
                  the photo passes: the same meter as the day screen's. */}
              <View style={styles.meterTrack}>
                <View
                  style={[
                    styles.meterFill,
                    {
                      width: `${Math.max(0, Math.min(100, scores[index] ?? 0))}%`,
                      backgroundColor: (scores[index] ?? 0) >= PASS_THRESHOLD ? hex : C.textMuted,
                    },
                  ]}
                />
              </View>
            </View>
          ))}
        </View>
      )}

      <View style={styles.footer}>
        <View style={styles.scoreLine}>
          <Text allowFontScaling={false} style={styles.score}>
            {average}
          </Text>
          <Text allowFontScaling={false} style={styles.scoreOutOf}>
            /100
          </Text>
        </View>
        <View style={styles.footerRight}>
          <View style={[styles.pill, passed ? styles.pillPass : styles.pillFail]}>
            <Ionicons name={passed ? 'checkmark' : 'close'} size={12} color={C.textPrimary} />
            <Text allowFontScaling={false} style={styles.pillText}>
              {passed ? 'Pass' : 'Fail'}
            </Text>
          </View>
          <Text allowFontScaling={false} style={styles.mono}>
            +{points} PTS
          </Text>
        </View>
      </View>
      <View style={styles.brand}>
        <Text allowFontScaling={false} style={styles.tagline}>
          {SHARE_TAGLINE}
        </Text>
        <AppStoreBadge height={26} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: SHARE_CARD_WIDTH,
    height: SHARE_CARD_HEIGHT,
    backgroundColor: C.background,
    borderRadius: 28,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: SHEEN.dark.edge,
    overflow: 'hidden',
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 14,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  // The spaced wordmark from the app's header (components/AppHeader.tsx).
  slogan: {
    ...fonts.primary,
    fontSize: 11.5,
    lineHeight: 16,
    color: C.textMuted,
    marginTop: 8,
  },
  grow: {
    flex: 1,
  },
  wordmark: {
    ...fonts.primary,
    fontSize: 15,
    letterSpacing: 6,
    color: C.textPrimary,
  },
  // Space Mono: hex, date, frame scores and points.
  mono: {
    ...fonts.mono,
    fontSize: 10,
    letterSpacing: 1,
    color: C.textMuted,
  },
  glass: {
    marginTop: 14,
    padding: 9,
    borderRadius: 20,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: SHEEN.dark.edge,
    overflow: 'hidden',
  },
  swatch: {
    borderRadius: 13,
    borderCurve: 'continuous',
  },
  swatchWithPhotos: {
    height: 96,
  },
  caption: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 12,
    marginTop: 9,
    paddingHorizontal: 3,
  },
  colorName: {
    ...fonts.primaryMedium,
    fontSize: 15,
    color: C.textPrimary,
    flexShrink: 1,
  },
  // The photos take all the room between the color panel and the score.
  photoRow: {
    flex: 1,
    flexDirection: 'row',
    gap: 7,
    marginTop: 12,
    marginBottom: 10,
  },
  photoCell: {
    flex: 1,
  },
  photo: {
    flex: 1,
    width: '100%',
    borderRadius: 11,
    borderCurve: 'continuous',
    backgroundColor: C.surface,
  },
  photoScore: {
    textAlign: 'center',
    marginTop: 5,
  },
  meterTrack: {
    height: 3,
    borderRadius: 2,
    backgroundColor: C.textPrimary + '1F',
    marginHorizontal: 8,
    marginTop: 4,
    overflow: 'hidden',
  },
  meterFill: {
    height: '100%',
    borderRadius: 2,
  },
  footer: {
    marginTop: 'auto',
    paddingTop: 4,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
  },
  scoreLine: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  // The big thin score, like the result screen's.
  score: {
    ...fonts.light,
    fontSize: 64,
    lineHeight: 68,
    letterSpacing: -2,
    color: C.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  scoreOutOf: {
    ...fonts.light,
    fontSize: 16,
    color: C.textMuted,
    marginLeft: 3,
  },
  // The sign-off row under a hairline: tagline left, App Store badge right.
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: C.textPrimary + '1A',
  },
  tagline: {
    ...fonts.mono,
    fontSize: 9.5,
    letterSpacing: 1.5,
    color: C.textPrimary,
  },
  footerRight: {
    alignItems: 'flex-end',
    gap: 6,
    paddingBottom: 8,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  pillPass: {
    borderColor: C.positive,
    backgroundColor: C.positive + '2E',
  },
  pillFail: {
    borderColor: C.signal,
    backgroundColor: C.signal + '2E',
  },
  pillText: {
    ...fonts.primaryMedium,
    fontSize: 12,
    color: C.textPrimary,
  },
});
