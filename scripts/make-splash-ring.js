// Builds assets/images/splash-ring.png from the app icon: the colour ring
// cut out with its full bevelled edges, a soft drop shadow so it looks
// lifted, and a gentle glass highlight. Also writes two previews
// (ring on the dark and light launch backgrounds) to the scratchpad.
const { PNG } = require('pngjs');
const fs = require('fs');
const path = require('path');

// Run from the project folder: node scripts/make-splash-ring.js
// Optional: pass a folder to also write a preview on both backgrounds.
const root = process.cwd();
const scratch = process.argv[2];
const src = PNG.sync.read(fs.readFileSync(path.join(root, 'assets/images/icon.png')));
const SW = src.width;

const CX = 511.5, CY = 511.5;
const RO = 385.6, RI = 202.2, EDGE = 1.2; // true edges, soft by about a pixel
const MARGIN = 70;                          // room for the shadow
const RING_D = Math.ceil(RO * 2);
const C = RING_D + MARGIN * 2;              // canvas size
const off = CX - RO - MARGIN;               // canvas origin in icon coordinates

const clamp = (v) => Math.min(1, Math.max(0, v));
const ringAlpha = (x, y) => {
  const d = Math.hypot(x - CX, y - CY);
  return clamp((RO - d) / EDGE + 0.5) * clamp((d - RI) / EDGE + 0.5);
};

// 1. Ring colour + alpha, with the glass light added.
const ring = new Float32Array(C * C * 4);
for (let y = 0; y < C; y++) {
  for (let x = 0; x < C; x++) {
    const ix = x + off, iy = y + off;
    const a = ringAlpha(ix + 0.5, iy + 0.5);
    if (a <= 0) continue;
    // Edge pixels in the icon are blended with its dark background, so
    // colours are read from just inside the ring's edges instead.
    const rd = Math.hypot(ix - CX, iy - CY) || 1;
    const sr = Math.min(RO - 3, Math.max(RI + 3, rd));
    const px = CX + ((ix - CX) * sr) / rd, py = CY + ((iy - CY) * sr) / rd;
    const sx = Math.min(SW - 1, Math.max(0, Math.round(px)));
    const sy = Math.min(SW - 1, Math.max(0, Math.round(py)));
    const si = (sy * SW + sx) * 4;
    let r = src.data[si], g = src.data[si + 1], b = src.data[si + 2];
    const dx = ix - CX, dy = iy - CY, d = Math.hypot(dx, dy);
    // Light from the top left: a bright band along the outer rim on that
    // side, a slightly darker one bottom right, and a soft sheen over the
    // upper half, like light on curved glass.
    const lit = (-dx - dy) / (Math.SQRT2 * d); // 1 at top left, -1 bottom right
    const rimBand = clamp(1 - (RO - d) / 26);
    const innerBand = clamp(1 - (d - RI) / 18);
    let lighten = 0.32 * rimBand * clamp(lit) + 0.14 * clamp(-dy / RO) * clamp((d - RI) / (RO - RI));
    let darken = 0.22 * rimBand * clamp(-lit) + 0.18 * innerBand * clamp(lit);
    r = r + (255 - r) * lighten; g = g + (255 - g) * lighten; b = b + (255 - b) * lighten;
    r *= 1 - darken; g *= 1 - darken; b *= 1 - darken;
    const i = (y * C + x) * 4;
    ring[i] = r; ring[i + 1] = g; ring[i + 2] = b; ring[i + 3] = a;
  }
}

// 2. Soft shadow: the ring's shape, moved down, blurred (three box blurs
// approximate a gaussian), as translucent black.
const SHADOW_DY = 16, BLUR = 16, SHADOW_ALPHA = 0.5;
let mask = new Float32Array(C * C);
for (let y = 0; y < C; y++) for (let x = 0; x < C; x++) {
  const sy = y - SHADOW_DY;
  if (sy < 0) continue;
  mask[y * C + x] = ring[(sy * C + x) * 4 + 3];
}
function boxBlur(m, rad) {
  const tmp = new Float32Array(C * C), out = new Float32Array(C * C), w = rad * 2 + 1;
  for (let y = 0; y < C; y++) {
    let s = 0;
    for (let x = -rad; x <= rad; x++) s += m[y * C + Math.min(C - 1, Math.max(0, x))];
    for (let x = 0; x < C; x++) {
      tmp[y * C + x] = s / w;
      s += m[y * C + Math.min(C - 1, x + rad + 1)] - m[y * C + Math.max(0, x - rad)];
    }
  }
  for (let x = 0; x < C; x++) {
    let s = 0;
    for (let y = -rad; y <= rad; y++) s += tmp[Math.min(C - 1, Math.max(0, y)) * C + x];
    for (let y = 0; y < C; y++) {
      out[y * C + x] = s / w;
      s += tmp[Math.min(C - 1, y + rad + 1) * C + x] - tmp[Math.max(0, y - rad) * C + x];
    }
  }
  return out;
}
for (let k = 0; k < 3; k++) mask = boxBlur(mask, Math.round(BLUR / 2));

// 3. Composite ring over shadow into an RGBA image.
const out = new PNG({ width: C, height: C, colorType: 6 });
for (let p = 0; p < C * C; p++) {
  const i = p * 4;
  const ra = ring[i + 3];
  const sa = mask[p] * SHADOW_ALPHA * (1 - ra);
  const a = ra + sa;
  if (a <= 0) continue;
  // shadow colour is black, so only the ring contributes colour
  out.data[i] = Math.round((ring[i] * ra) / a);
  out.data[i + 1] = Math.round((ring[i + 1] * ra) / a);
  out.data[i + 2] = Math.round((ring[i + 2] * ra) / a);
  out.data[i + 3] = Math.round(a * 255);
}
fs.writeFileSync(path.join(root, 'assets/images/splash-ring.png'), PNG.sync.write(out));

// 4. Previews on both launch backgrounds, side by side (optional).
if (scratch) {
const backgrounds = [[16, 16, 14], [243, 240, 232]];
const prev = new PNG({ width: C * 2, height: C });
for (let k = 0; k < 2; k++) for (let y = 0; y < C; y++) for (let x = 0; x < C; x++) {
  const si = (y * C + x) * 4, di = (y * C * 2 + x + k * C) * 4; prev.data[di + 3] = 255;
  const a = out.data[si + 3] / 255, bg = backgrounds[k];
  for (let c = 0; c < 3; c++) prev.data[di + c] = Math.round(out.data[si + c] * a + bg[c] * (1 - a));
}
fs.writeFileSync(path.join(scratch, 'ring_preview.png'), PNG.sync.write(prev));
}
console.log(JSON.stringify({ canvas: C, ringDiameter: RING_D }));
