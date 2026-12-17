import { forwardRef } from 'react';
import { StyleSheet, View } from 'react-native';

import { darkColors } from '../constants/theme';
import { SHARE_CARD_HEIGHT, SHARE_CARD_WIDTH, ShareCard, ambientGlow, type ShareCardProps } from './ShareCard';

// The two pictures made from the share card (components/ShareCard.tsx).
// Both are drawn out of sight by components/ShareActions.tsx and captured
// as images by lib/shareResult.ts.

// Room around the card for its shadow, in points. Instagram sticker
// images keep their transparency, so this margin is see-through and only
// the shadow shows in it.
export const STICKER_MARGIN = 24;
export const STICKER_WIDTH = SHARE_CARD_WIDTH + 2 * STICKER_MARGIN; // 368
export const STICKER_HEIGHT = SHARE_CARD_HEIGHT + 2 * STICKER_MARGIN; // 528

// The share sheet picture (Messages, Save Image): 4:5, the shape photo
// apps show best. Captured at 1080 x 1350.
export const SHEET_WIDTH = 432;
export const SHEET_HEIGHT = 540;

// The card with its soft drop shadow. The shadow sits on this outer view
// because the card itself clips its content to its rounded corners, which
// would clip a shadow too.
function FloatingCard(props: ShareCardProps) {
  return (
    <View style={styles.shadow}>
      <ShareCard {...props} />
    </View>
  );
}

// For Instagram: the card on a transparent background, sent as a sticker
// that players can move and resize on their Story.
export const ShareSticker = forwardRef<View, ShareCardProps>(function ShareSticker(props, ref) {
  return (
    <View ref={ref} collapsable={false} style={styles.sticker}>
      <FloatingCard {...props} />
    </View>
  );
});

// For the share sheet: the card centered on Gamut's dark background with
// the day's color glowing in from the corners, so there are no
// see-through corners in the Photos app.
export const ShareSheetImage = forwardRef<View, ShareCardProps>(function ShareSheetImage(props, ref) {
  return (
    <View
      ref={ref}
      collapsable={false}
      style={[styles.sheet, { experimental_backgroundImage: ambientGlow(props.hex) }]}
    >
      <FloatingCard {...props} />
    </View>
  );
});

const styles = StyleSheet.create({
  shadow: {
    borderRadius: 28,
    borderCurve: 'continuous',
    // A wide soft shadow below the card plus a tighter one close to it.
    boxShadow: '0px 18px 36px rgba(0, 0, 0, 0.5), 0px 4px 10px rgba(0, 0, 0, 0.35)',
  },
  sticker: {
    width: STICKER_WIDTH,
    height: STICKER_HEIGHT,
    padding: STICKER_MARGIN,
    backgroundColor: 'transparent',
  },
  sheet: {
    width: SHEET_WIDTH,
    height: SHEET_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: darkColors.background,
  },
});
