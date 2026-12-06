import * as MediaLibrary from 'expo-media-library';

import { getSaveToLibrary } from './cameraPrefs';

// Copies a photo kept with Gamut's camera into the iPhone's photo library
// (it shows up in Recents), unless the "Save photos to library" switch in
// Settings is off.
//
// It asks only for "add photos" permission: Gamut can add to the library
// but never read it. That is also why there is no "Gamut" album: iOS only
// lets apps with full library access make albums.
//
// It never throws. Saving to the library is a bonus; if permission is
// refused or anything fails, the photo still counts in the game.
export async function saveKeptPhoto(uri: string): Promise<void> {
  try {
    if (!(await getSaveToLibrary())) return;
    const permission = await MediaLibrary.requestPermissionsAsync(true); // true = add only
    if (!permission.granted) return;
    // createAssetAsync copies the original file as is: full quality,
    // with the camera's details (lens, exposure). saveToLibraryAsync would
    // re-compress it and drop those. With add-only permission it may
    // report an error after saving (it can't read the new photo back);
    // that is caught below and doesn't matter.
    await MediaLibrary.createAssetAsync(uri);
  } catch (error) {
    // A log line, not a warning: the add-only case above can land here
    // after a successful save, and a warning would pop up on every Keep
    // in the dev app.
    console.log('[camera] library save reported', error);
  }
}
