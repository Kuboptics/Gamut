import { Alert, Linking, Share, type View } from 'react-native';

import { META_APP_ID, SHARE_PAGE_URL } from '../constants/links';

// Sharing a result: capturing the share card as an image, then handing it
// to Instagram Stories or to the iPhone share sheet.
//
// The two libraries used here are native code, so they only work in an
// app build that includes them. They are loaded only when a share is
// asked for, so an older build still opens the share screen and says
// what's missing instead of crashing.

type ViewShot = typeof import('react-native-view-shot');
type RNShare = typeof import('react-native-share');

function loadViewShot(): ViewShot | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('react-native-view-shot') as ViewShot;
  } catch {
    return null;
  }
}

function loadShare(): RNShare | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('react-native-share') as RNShare;
  } catch {
    return null;
  }
}

function needsNewBuild() {
  Alert.alert('Not in this build yet', 'Sharing needs a newer version of the app.');
}

// The page a Story links to, carrying the day's color and score so the
// page can show them: https://kuboptics.github.io/gamut-app/?c=6E8B5A&s=82
export function sharePageLink(hex: string, score: number): string {
  return `${SHARE_PAGE_URL}?c=${hex.replace('#', '').toUpperCase()}&s=${score}`;
}

// The share card as a 1080 x 1920 PNG (an Instagram Story's size).
async function captureCard(card: View, result: 'tmpfile' | 'base64'): Promise<string | null> {
  const viewShot = loadViewShot();
  if (!viewShot) return null;
  return viewShot.captureRef(card, { format: 'png', width: 1080, height: 1920, result });
}

// The day's color, darkened, for the Story's background around the card.
function dimmed(hex: string): string {
  const value = parseInt(hex.replace('#', ''), 16);
  const channel = (shift: number) => Math.round(((value >> shift) & 255) * 0.35);
  const toHex = (n: number) => n.toString(16).padStart(2, '0');
  return `#${toHex(channel(16))}${toHex(channel(8))}${toHex(channel(0))}`;
}

export async function shareToInstagramStory(card: View, hex: string, score: number): Promise<void> {
  const share = loadShare();
  if (!share || !loadViewShot()) {
    needsNewBuild();
    return;
  }
  if (!META_APP_ID) {
    Alert.alert('Instagram is not set up yet', 'The app needs its Meta app ID before it can post Stories.');
    return;
  }
  const hasInstagram = await Linking.canOpenURL('instagram-stories://share').catch(() => false);
  if (!hasInstagram) {
    Alert.alert('Instagram is not installed', 'Install Instagram to share your result as a Story.');
    return;
  }
  const image = await captureCard(card, 'base64');
  if (!image) return;

  const link = sharePageLink(hex, score);

  // Instagram gives no way for other apps to add a Link sticker or put
  // a link on the clipboard for one (tested: it ignores linkUrl, and a
  // link on the clipboard is gone by the time you paste). So the card prints the page address, and the
  // player can type it into a Link sticker.
  await share.default.shareSingle({
    social: share.Social.InstagramStories,
    appId: META_APP_ID,
    backgroundImage: `data:image/png;base64,${image}`,
    backgroundTopColor: dimmed(hex),
    backgroundBottomColor: dimmed(hex),
    // Only honored for apps Instagram has approved; harmless otherwise.
    attributionURL: link,
  });
}

// The iPhone share sheet (Messages, Save Image, and so on) with the card.
export async function shareMore(card: View): Promise<void> {
  const file = await captureCard(card, 'tmpfile').catch(() => null);
  if (!file) {
    needsNewBuild();
    return;
  }
  await Share.share({ url: file.startsWith('file://') ? file : `file://${file}` });
}
