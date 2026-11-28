// Color math: sRGB <-> linear <-> XYZ <-> CIELAB, HSL, hex helpers.
export type RGB = [number, number, number];
export type Lab = [number, number, number];

const toLin = new Float32Array(256);
for (let i = 0; i < 256; i++) {
  const c = i / 255;
  toLin[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}
export function linToSrgb(v: number): number {
  const c = v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
  return c * 255;
}
const fLab = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
const fInv = (t: number) => (t > 0.206893 ? t * t * t : (t - 16 / 116) / 7.787);

export function rgbToLab(r: number, g: number, b: number, out: Lab | Float32Array = [0, 0, 0], o = 0): Lab | Float32Array {
  const R = toLin[r | 0], G = toLin[g | 0], B = toLin[b | 0];
  const x = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047;
  const y = R * 0.2126 + G * 0.7152 + B * 0.0722;
  const z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
  const fx = fLab(x), fy = fLab(y), fz = fLab(z);
  out[o] = 116 * fy - 16;
  out[o + 1] = 500 * (fx - fy);
  out[o + 2] = 200 * (fy - fz);
  return out;
}

export function labToRgb(L: number, a: number, b: number, out: number[] | Uint8ClampedArray = [0, 0, 0], o = 0) {
  const fy = (L + 16) / 116, fx = fy + a / 500, fz = fy - b / 200;
  const x = fInv(fx) * 0.95047, y = fInv(fy), z = fInv(fz) * 1.08883;
  const R = x * 3.2406 + y * -1.5372 + z * -0.4986;
  const G = x * -0.9689 + y * 1.8758 + z * 0.0415;
  const B = x * 0.0557 + y * -0.204 + z * 1.057;
  out[o] = linToSrgb(R < 0 ? 0 : R > 1 ? 1 : R);
  out[o + 1] = linToSrgb(G < 0 ? 0 : G > 1 ? 1 : G);
  out[o + 2] = linToSrgb(B < 0 ? 0 : B > 1 ? 1 : B);
  return out;
}

export const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);

export function hexToRgb(hex: string): RGB {
  let h = hex.replace('#', '').trim();
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h.slice(0, 6), 16);
  if (Number.isNaN(n)) return [0, 0, 0];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function rgbToHex(r: number, g: number, b: number): string {
  const c = (v: number) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0');
  return '#' + c(r) + c(g) + c(b);
}
export const isHex = (s: string) => /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.test(s.trim());

export function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0, s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
  }
  return [h, s * 100, l * 100];
}
export function hslToRgb(h: number, s: number, l: number): RGB {
  h = ((h % 360) + 360) % 360; s = clamp(s / 100); l = clamp(l / 100);
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0, g = 0, b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
}

export const hexToLab = (hex: string): Lab => {
  const [r, g, b] = hexToRgb(hex);
  return rgbToLab(r, g, b) as Lab;
};
export const labToHex = (l: Lab | number[]) => {
  const c = labToRgb(l[0], l[1], l[2]);
  return rgbToHex(c[0], c[1], c[2]);
};
export const luma = (hex: string) => {
  const [r, g, b] = hexToRgb(hex);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** Human readable German name for a color, used for auto-detected groups. */
export function colorName(hex: string): string {
  const [r, g, b] = hexToRgb(hex);
  const [h, s, l] = rgbToHsl(r, g, b);
  if (l < 15 || (l < 20 && s < 30)) return 'Schwarz';
  if (l > 92 && s < 25) return 'Weiß';
  if (s < 12) return l < 35 ? 'Dunkelgrau' : l > 70 ? 'Hellgrau' : 'Grau';
  const dark = l < 30, light = l > 68;
  let base: string;
  if (h < 15 || h >= 345) base = dark ? 'Dunkelrot' : 'Rot';
  else if (h < 45) {
    if (s < 45 && l > 55) base = 'Beige';
    else base = dark ? 'Dunkelbraun' : l < 50 ? 'Braun' : light ? 'Sand' : 'Ocker';
  } else if (h < 70) {
    if (s < 45 && l > 50) base = light ? 'Sand' : 'Khaki';
    else base = l < 45 ? 'Oliv' : light ? 'Hellgelb' : 'Gelb';
  } else if (h < 100) base = l < 45 ? (dark ? 'Dunkeloliv' : 'Oliv') : light ? 'Hellgrün' : 'Gelbgrün';
  else if (h < 160) base = dark ? 'Dunkelgrün' : light ? 'Hellgrün' : 'Grün';
  else if (h < 200) base = dark ? 'Petrol' : 'Türkis';
  else if (h < 250) base = dark ? 'Dunkelblau' : light ? 'Hellblau' : 'Blau';
  else if (h < 290) base = dark ? 'Dunkelviolett' : 'Violett';
  else base = dark ? 'Weinrot' : 'Pink';
  if (s < 25 && !['Beige', 'Sand', 'Khaki'].includes(base)) base = (dark ? 'Dunkles ' : '') + 'Graugrün'.replace('grün', hueWord(h));
  return base;
}
function hueWord(h: number) {
  if (h < 45 || h >= 345) return 'braun';
  if (h < 170) return 'grün';
  if (h < 260) return 'blau';
  return 'violett';
}

/** Deterministic PRNG (mulberry32). */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const uid = () => Math.random().toString(36).slice(2, 10);
