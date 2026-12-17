import * as Clipboard from 'expo-clipboard';
import { Alert, Linking, Share, type View } from 'react-native';

import { META_APP_ID, SHARE_PAGE_URL } from '../constants/links';
import { storyBackground } from './shareColors';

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

// A drawn view (components/ShareFrames.tsx) as a PNG. With no size
// given, the picture is the view's own size at the screen's sharpness
// (3 pixels per point on most iPhones), which keeps the card sharp when
// players enlarge the sticker. PNG keeps the sticker's see-through room
// around the card.
async function captureView(view: View, result: 'tmpfile' | 'base64'): Promise<string | null> {
  const viewShot = loadViewShot();
  if (!viewShot) return null;
  return viewShot.captureRef(view, { format: 'png', result });
}

// Copies the link to this day's share page, for a Link sticker on the Story.
export async function copyShareLink(hex: string, score: number): Promise<void> {
  await Clipboard.setStringAsync(sharePageLink(hex, score));
}

// Opens Instagram with the card as a sticker on a new Story, over a
// gradient of the day's color. Resolves true only when Instagram opened,
// so the caller knows to copy the link when the player comes back.
export async function shareToInstagramStory(sticker: View, hex: string, score: number): Promise<boolean> {
  const share = loadShare();
  if (!share || !loadViewShot()) {
    needsNewBuild();
    return false;
  }
  if (!META_APP_ID) {
    Alert.alert('Instagram is not set up yet', 'The app needs its Meta app ID before it can post Stories.');
    return false;
  }
  const hasInstagram = await Linking.canOpenURL('instagram-stories://share').catch(() => false);
  if (!hasInstagram) {
    Alert.alert('Instagram is not installed', 'Install Instagram to share your result as a Story.');
    return false;
  }
  const image = await captureView(sticker, 'base64');
  if (!image) return false;

  const link = sharePageLink(hex, score);
  const background = storyBackground(hex);

  // Instagram gives no way for other apps to add a Link sticker (tested: it
  // ignores linkUrl). The sticker itself travels to Instagram through the
  // iPhone clipboard, which replaces anything copied before. So the card
  // shows the App Store badge, and the app copies the link when the player
  // comes back from Instagram (components/ShareActions.tsx), ready to paste
  // into a Link sticker.
  await share.default.shareSingle({
    social: share.Social.InstagramStories,
    appId: META_APP_ID,
    stickerImage: `data:image/png;base64,${image}`,
    backgroundTopColor: background.top,
    backgroundBottomColor: background.bottom,
    // Only honored for apps Instagram has approved; harmless otherwise.
    attributionURL: link,
  });
  return true;
}

// The iPhone share sheet (Messages, Save Image, and so on) with the card
// on its 4:5 background.
export async function shareMore(sheet: View): Promise<void> {
  const file = await captureView(sheet, 'tmpfile').catch(() => null);
  if (!file) {
    needsNewBuild();
    return;
  }
  await Share.share({
    url: file.startsWith('file://') ? file : `file://${file}`,
  });
}
