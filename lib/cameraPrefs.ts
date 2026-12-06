import AsyncStorage from '@react-native-async-storage/async-storage';

// The camera choices the phone remembers between visits. Each is stored
// as 'on' or 'off'. If reading fails for any reason, the default is used,
// so a storage hiccup never breaks the camera.

const GRID_KEY = 'camera.grid'; // same key the test screen used
const DOT_KEY = 'camera.dot';
const SAVE_KEY = 'camera.saveToLibrary';

async function readSwitch(key: string, fallback: boolean): Promise<boolean> {
  try {
    const value = await AsyncStorage.getItem(key);
    if (value === 'on') return true;
    if (value === 'off') return false;
    return fallback;
  } catch {
    return fallback;
  }
}

async function writeSwitch(key: string, on: boolean): Promise<void> {
  try {
    await AsyncStorage.setItem(key, on ? 'on' : 'off');
  } catch {
    // Not remembered this time; the choice still applies until the camera closes.
  }
}

// The thirds grid over the picture. Off until turned on.
export const getGrid = () => readSwitch(GRID_KEY, false);
export const setGrid = (on: boolean) => writeSwitch(GRID_KEY, on);

// The day's color dot in the centre square. On until turned off.
export const getShowDot = () => readSwitch(DOT_KEY, true);
export const setShowDot = (on: boolean) => writeSwitch(DOT_KEY, on);

// Saving kept photos to the iPhone's photo library (Settings switch). On
// until turned off.
export const getSaveToLibrary = () => readSwitch(SAVE_KEY, true);
export const setSaveToLibrary = (on: boolean) => writeSwitch(SAVE_KEY, on);
