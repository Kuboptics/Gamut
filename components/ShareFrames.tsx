import { forwardRef } from 'react';
import { StyleSheet, View } from 'react-native';

import { darkColors } from '../constants/theme';
import { CARD_SHADOW, STICKER_PADDING } from '../lib/shareLayout';
import { SHARE_CARD_HEIGHT, SHARE_CARD_WIDTH, ShareCard, ambientGlow, type ShareCardProps } from './ShareCard';

// The two pictures made from the share card (components/ShareCard.tsx).
// Both are drawn out of sight by components/ShareActions.tsx and captured
// as images by lib/shareResult.ts.

// The sticker picture: the card plus see-through room for its shadow
// (STICKER_PADDING in lib/shareLayout.ts, which a test checks is enough).
// Instagram sticker images keep their transparency, so only the shadow
// shows in that room.
export const STICKER_WIDTH = SHARE_CARD_WIDTH + 2 * STICKER_PADDING.side; // 384
export const STICKER_HEIGHT = SHARE_CARD_HEIGHT + STICKER_PADDING.top + STICKER_PADDING.bottom; // 548

// The share sheet picture (Messages, Save Image): 4:5, the shape photo
// apps show best.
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
    boxShadow: `0px ${CARD_SHADOW.offsetY}px ${CARD_SHADOW.blur}px rgba(0, 0, 0, 0.45), 0px 3px 8px rgba(0, 0, 0, 0.3)`,
  },
  sticker: {
    width: STICKER_WIDTH,
    height: STICKER_HEIGHT,
    paddingTop: STICKER_PADDING.top,
    paddingHorizontal: STICKER_PADDING.side,
    paddingBottom: STICKER_PADDING.bottom,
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
