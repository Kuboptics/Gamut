// The small bits of math behind Gamut's camera: which zoom buttons a
// phone gets, how zoom values are written, and how the brightness dial's
// position turns into exposure. Kept here, apart from the screen, so they
// can be tested on their own (see cameraMath.test.ts).
//
// The functions marked 'worklet' also run on the animation thread, so the
// dial can update its reading without going through React.

// The brightness dial never goes past this many stops either way, even
// on phones that allow more: beyond it a photo is mostly white or black.
export const EV_LIMIT = 2;

// The dial's "sticky" zone around 0, in dial units: anywhere inside it
// reads as exactly 0, so going back to 0 doesn't need a careful drag.
export const DETENT = 0.15;

// The camera reports zoom in raw numbers where its widest lens is 1. On
// a phone with an ultra wide lens, the iPhone camera calls that lens
// 0.5x and the main lens 1x, so raw numbers are multiplied by this to
// get what the iPhone shows (raw 2 is 1x, raw 10 is 5x). The main lens
// is the first switch point. Without an ultra wide lens, raw zoom is
// already what the iPhone shows.
export function displayZoomMultiplier(hasUltraWide: boolean, switchFactors: number[]): number {
  if (!hasUltraWide || switchFactors.length === 0) return 1;
  return 1 / switchFactors[0];
}

// One zoom button per real lens, in the numbers the iPhone shows (0.5, 1,
// 3, 5...): the widest lens (the device's minimum zoom) and each switch
// point, already multiplied by displayZoomMultiplier. Rounded to one
// decimal so tiny float differences don't make two buttons for one lens.
export function lensButtons(minZoom: number, switchFactors: number[]): number[] {
  const rounded = [minZoom, ...switchFactors].map((z) => Math.round(z * 10) / 10);
  return [...new Set(rounded)].sort((a, b) => a - b);
}

// How a zoom value is written on its button: ".5", "1", "2.4", "5".
export function formatZoom(z: number): string {
  const r = Math.round(z * 10) / 10;
  if (r < 1) return `.${Math.round(r * 10)}`;
  return Number.isInteger(r) ? String(r) : r.toFixed(1);
}

// Dial position ("raw") to exposure in stops. Inside the detent it is 0;
// past it, the rest of the dial maps evenly onto the remaining range.
export function rawToEv(raw: number): number {
  'worklet';
  const a = Math.abs(raw);
  if (a <= DETENT) return 0;
  return (Math.sign(raw) * ((a - DETENT) * EV_LIMIT)) / (EV_LIMIT - DETENT);
}

// The reverse: where on the dial a given exposure sits.
export function evToRaw(ev: number): number {
  'worklet';
  if (ev === 0) return 0;
  return Math.sign(ev) * ((Math.abs(ev) * (EV_LIMIT - DETENT)) / EV_LIMIT + DETENT);
}

// The reading under the dial: "EV 0.0", "EV +0.3", "EV −1.0" (a true
// minus sign, which lines up with the plus in Space Mono).
// `unit` false leaves the "EV " off, for when it is written separately.
export function formatEv(ev: number, unit = true): string {
  'worklet';
  const r = Math.round(ev * 10) / 10;
  const sign = r > 0 ? '+' : r < 0 ? '−' : '';
  return `${unit ? 'EV ' : ''}${sign}${Math.abs(r).toFixed(1)}`;
}

// The stops this phone's camera allows, cut to plus or minus EV_LIMIT.
export function evRange(minBias: number, maxBias: number): { min: number; max: number } {
  return { min: Math.max(-EV_LIMIT, minBias), max: Math.min(EV_LIMIT, maxBias) };
}

// What a tap or a hold asks the camera to measure at that point: exposure
// ('AE') and focus ('AF'), but only what this camera supports. Older front
// cameras have fixed focus, and asking them for 'AF' makes the request
// fail halfway, leaving a lock badge on screen with nothing locked.
export function meteringModes(supportsFocus: boolean, supportsExposure: boolean): ('AE' | 'AF')[] {
  const modes: ('AE' | 'AF')[] = [];
  if (supportsExposure) modes.push('AE');
  if (supportsFocus) modes.push('AF');
  return modes;
}
