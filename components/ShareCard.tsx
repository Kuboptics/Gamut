import { Ionicons } from '@expo/vector-icons';
import { forwardRef } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';

import { SHARE_PAGE_URL } from '../constants/links';
import { darkColors, fonts } from '../constants/theme';
import { PASS_THRESHOLD } from '../context/RoundContext';
import { AMBIENT_INTENSITY, withOpacity } from './AmbientBackground';
import { SHEEN, TINT } from './GlassSurface';

// The share card's size in points. Captured at 3x, this makes a
// 1080 x 1920 image: exactly an Instagram Story.
export const SHARE_CARD_WIDTH = 360;
export const SHARE_CARD_HEIGHT = 640;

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
};

// One line under the wordmark, so someone who has never heard of Gamut
// understands the card at a glance.
export const SHARE_SLOGAN = 'One color a day. Find it, photograph it, match it.';

// Where to find Gamut, printed at the bottom of the card so anyone seeing
// the Story knows where to go, even if the sharer adds no Link sticker:
// "kuboptics.github.io/gamut-app".
const PAGE_ADDRESS = SHARE_PAGE_URL.replace(/^https?:\/\//, '').replace(/\/$/, '');

// Always in Gamut's dark look, whatever the app's own light or dark
// setting, so every shared card looks the same.
const C = darkColors;

function shortDate(dateKey: string): string {
  const [year, month, day] = dateKey.split('-');
  return `${day}.${month}.${year.slice(2)}`;
}

// The day's color glowing in from the corners, the same three glows as
// the app's background (components/AmbientBackground.tsx).
function ambientGlow(hex: string): string {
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

// The image a player shares: design A, "Specimen". The day's color in a
// glass panel, the three photos with their scores, and the round's score
// with its verdict and points. Drawn at a fixed size so the image is the
// same on every iPhone; app/share.tsx scales it down to preview it and
// captures it at full size.
export const ShareCard = forwardRef<View, ShareCardProps>(function ShareCard(
  { hex, colorName, dateKey, scores, photoUris, average, passed, points },
  ref
) {
  const hasPhotos = photoUris.length > 0;
  return (
    <View
      ref={ref}
      collapsable={false}
      style={[styles.card, { experimental_backgroundImage: ambientGlow(hex) }]}
    >
      <View style={styles.header}>
        <Text style={styles.wordmark}>GAMUT</Text>
        <Text style={styles.mono}>{shortDate(dateKey)}</Text>
      </View>
      <Text style={styles.slogan}>{SHARE_SLOGAN}</Text>

      {/* Without photos, the color panel takes the photos' space too. */}
      <View style={[styles.glass, !hasPhotos && styles.grow, { experimental_backgroundImage: glassImage(hex) }]}>
        <View style={[styles.swatch, hasPhotos ? styles.swatchWithPhotos : styles.grow, { backgroundColor: hex }]} />
        <View style={styles.caption}>
          <Text style={styles.colorName} numberOfLines={1}>
            {colorName}
          </Text>
          <Text style={styles.mono}>{hex.toUpperCase()}</Text>
        </View>
      </View>

      {hasPhotos && (
        <View style={styles.photoRow}>
          {photoUris.map((uri, index) => (
            <View key={index} style={styles.photoCell}>
              <Image source={{ uri }} style={styles.photo} />
              <Text style={[styles.mono, styles.photoScore]}>{scores[index] ?? 0}</Text>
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
          <Text style={styles.score}>{average}</Text>
          <Text style={styles.scoreOutOf}>/100</Text>
        </View>
        <View style={styles.footerRight}>
          <View style={[styles.pill, passed ? styles.pillPass : styles.pillFail]}>
            <Ionicons name={passed ? 'checkmark' : 'close'} size={14} color={C.textPrimary} />
            <Text style={styles.pillText}>{passed ? 'Pass' : 'Fail'}</Text>
          </View>
          <Text style={styles.mono}>+{points} PTS</Text>
        </View>
      </View>
      <Text style={[styles.mono, styles.address]}>{PAGE_ADDRESS}</Text>
    </View>
  );
});

const styles = StyleSheet.create({
  card: {
    width: SHARE_CARD_WIDTH,
    height: SHARE_CARD_HEIGHT,
    backgroundColor: C.background,
    overflow: 'hidden',
    paddingHorizontal: 24,
    paddingTop: 30,
    paddingBottom: 20,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  // The spaced wordmark from the app's header (components/AppHeader.tsx).
  slogan: {
    ...fonts.primary,
    fontSize: 13,
    lineHeight: 18,
    color: C.textMuted,
    marginTop: 12,
  },
  grow: {
    flex: 1,
  },
  wordmark: {
    ...fonts.primary,
    fontSize: 17,
    letterSpacing: 7,
    color: C.textPrimary,
  },
  // Space Mono: hex, date, frame scores and points.
  mono: {
    ...fonts.mono,
    fontSize: 11,
    letterSpacing: 1,
    color: C.textMuted,
  },
  glass: {
    marginTop: 18,
    padding: 12,
    borderRadius: 26,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: SHEEN.dark.edge,
    overflow: 'hidden',
  },
  swatch: {
    borderRadius: 16,
    borderCurve: 'continuous',
  },
  swatchWithPhotos: {
    height: 150,
  },
  caption: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 12,
    marginTop: 12,
    paddingHorizontal: 4,
  },
  colorName: {
    ...fonts.primaryMedium,
    fontSize: 18,
    color: C.textPrimary,
    flexShrink: 1,
  },
  // The photos take all the room between the color panel and the score.
  photoRow: {
    flex: 1,
    flexDirection: 'row',
    gap: 9,
    marginTop: 14,
    marginBottom: 18,
  },
  photoCell: {
    flex: 1,
  },
  photo: {
    flex: 1,
    width: '100%',
    borderRadius: 14,
    borderCurve: 'continuous',
    backgroundColor: C.surface,
  },
  photoScore: {
    textAlign: 'center',
    marginTop: 7,
  },
  meterTrack: {
    height: 3,
    borderRadius: 2,
    backgroundColor: C.textPrimary + '1F',
    marginHorizontal: 10,
    marginTop: 6,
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
    fontSize: 84,
    lineHeight: 88,
    letterSpacing: -3,
    color: C.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  scoreOutOf: {
    ...fonts.light,
    fontSize: 20,
    color: C.textMuted,
    marginLeft: 4,
  },
  address: {
    textAlign: 'center',
    fontSize: 10,
    marginTop: 14,
  },
  footerRight: {
    alignItems: 'flex-end',
    gap: 8,
    paddingBottom: 14,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 5,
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
    fontSize: 14,
    color: C.textPrimary,
  },
});
