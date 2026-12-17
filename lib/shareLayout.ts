// Sizes for the share card's sticker picture (components/ShareFrames.tsx),
// kept here so a test can check them without drawing anything.

// The card's soft drop shadow, in points: moved down by offsetY and
// blurred over `blur`.
export const CARD_SHADOW = { offsetY: 12, blur: 28 };

// The see-through room around the card in the sticker picture, in points.
// More below than above, because the shadow falls downward.
export const STICKER_PADDING = { top: 24, side: 32, bottom: 44 };

// True when the shadow fades out inside the padding on every side. If it
// doesn't, the picture's edge cuts the shadow off in a hard straight line.
export function shadowFits(
  padding: { top: number; side: number; bottom: number },
  shadow: { offsetY: number; blur: number }
): boolean {
  return (
    padding.bottom >= shadow.offsetY + shadow.blur &&
    padding.side >= shadow.blur &&
    padding.top >= shadow.blur - shadow.offsetY
  );
}
