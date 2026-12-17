// Colors for sharing a result.

// The two colors Instagram paints behind the share card sticker: the
// day's color dimmed at the top, and darker still at the bottom, so the
// card always floats on a dark gradient of its own color. Instagram only
// lets other apps set these two flat colors, not a picture.
export function storyBackground(hex: string): { top: string; bottom: string } {
  const value = parseInt(hex.replace('#', ''), 16);
  // Each channel (red, green, blue) multiplied by a factor below 1 is the
  // same color, only darker.
  const scaled = (factor: number) => {
    const channel = (shift: number) => Math.round(((value >> shift) & 255) * factor);
    const toHex = (n: number) => n.toString(16).padStart(2, '0');
    return `#${toHex(channel(16))}${toHex(channel(8))}${toHex(channel(0))}`;
  };
  return { top: scaled(0.35), bottom: scaled(0.15) };
}
