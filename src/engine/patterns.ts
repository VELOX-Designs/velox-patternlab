// Procedural, seamlessly tileable pattern generators (all seeded / reproducible).
import { hexToRgb, rng, luma, clamp, rgbToLab, labToRgb, hexToLab } from './color';
import type { PatternParams, PatternStyle } from './types';
import type { Img } from './segment';

// ---------------------------------------------------------------- uploaded template images
/** id -> square image; filled by lib/tplimages. version bumps when images arrive (cache keys). */
export const imageRegistry = new Map<string, Img>();
export const imageRegistryVersion = { v: 0 };

function resample(src: Img, S: number): Img {
  const c = new OffscreenCanvas(src.w, src.h);
  c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(src.data), src.w, src.h), 0, 0);
  const o = new OffscreenCanvas(S, S);
  const g = o.getContext('2d')!;
  g.imageSmoothingQuality = 'high';
  g.drawImage(c, 0, 0, S, S);
  return { w: S, h: S, data: g.getImageData(0, 0, S, S).data };
}

/** blend the image with a half-offset copy so opposite edges match (classic offset-and-blend) */
function makeSeamless(img: Img): Img {
  const { w, h, data } = img;
  const out = new Uint8ClampedArray(data.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const ex = Math.min(x, w - 1 - x) / (w / 2), ey = Math.min(y, h - 1 - y) / (h / 2);
    let k = Math.min(ex, ey) * 2.2; k = k > 1 ? 1 : k * k * (3 - 2 * k); // weight of the original
    const o = (y * w + x) * 4, s = (((y + (h >> 1)) % h) * w + ((x + (w >> 1)) % w)) * 4;
    for (let c = 0; c < 4; c++) out[o + c] = data[o + c] * k + data[s + c] * (1 - k);
  }
  return { w, h, data: out };
}

function imagePattern(P: PatternParams, S: number): Img {
  const src = P.imageId ? imageRegistry.get(P.imageId) : undefined;
  if (!src) {
    const d = new Uint8ClampedArray(S * S * 4);
    for (let i = 0; i < S * S; i++) { const x = i % S, y = (i / S) | 0; const v = ((x >> 4) + (y >> 4)) % 2 ? 60 : 40; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; }
    return { w: S, h: S, data: d };
  }
  let img = resample(src, S);
  if (P.tileable) img = makeSeamless(img);
  // recolor: each pixel moves with its nearest source colors (soft) and keeps its own detail
  const from = (P.imageColors ?? []).map(hexToLab);
  const to = from.map((f, i) => (P.colors[i] ? hexToLab(P.colors[i]) : f));
  const changed = from.some((f, i) => f[0] !== to[i][0] || f[1] !== to[i][1] || f[2] !== to[i][2]);
  if (changed || P.contrast) {
    const d = img.data;
    const lab: [number, number, number] = [0, 0, 0];
    const rgb = [0, 0, 0];
    const k = 1 + P.contrast;
    for (let i = 0; i < S * S; i++) {
      const o = i * 4;
      rgbToLab(d[o], d[o + 1], d[o + 2], lab);
      let L = lab[0], a = lab[1], b = lab[2];
      if (changed) {
        let b1 = -1, b2 = -1, d1 = Infinity, d2 = Infinity;
        for (let c = 0; c < from.length; c++) {
          const dd = (L - from[c][0]) ** 2 + (a - from[c][1]) ** 2 + (b - from[c][2]) ** 2;
          if (dd < d1) { d2 = d1; b2 = b1; d1 = dd; b1 = c; } else if (dd < d2) { d2 = dd; b2 = c; }
        }
        let w1 = 1;
        if (b2 >= 0) { const s1 = Math.sqrt(d1), s2 = Math.sqrt(d2); w1 = Math.min(1, 0.5 + (s2 - s1) / 12); }
        const sh = (c: number, w: number) => { L += (to[c][0] - from[c][0]) * w; a += (to[c][1] - from[c][1]) * w; b += (to[c][2] - from[c][2]) * w; };
        const l0 = L, a0 = a, b0 = b;
        sh(b1, w1);
        if (b2 >= 0 && w1 < 1) { const dL = L - l0, da = a - a0, db = b - b0; L = l0; a = a0; b = b0; sh(b2, 1 - w1); L += dL; a += da; b += db; }
      }
      if (P.contrast) L = 50 + (L - 50) * k;
      labToRgb(Math.max(0, Math.min(100, L)), a, b, rgb);
      d[o] = rgb[0]; d[o + 1] = rgb[1]; d[o + 2] = rgb[2];
    }
  }
  return img;
}

// ---------------------------------------------------------------- periodic noise
function hash(x: number, y: number, s: number): number {
  let h = (x * 374761393 + y * 668265263 + s * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

/** value noise, periodic with integer period px/py (lattice units) */
function vnoise(x: number, y: number, px: number, py: number, s: number): number {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const x0 = ((xi % px) + px) % px, y0 = ((yi % py) + py) % py;
  const x1 = (x0 + 1) % px, y1 = (y0 + 1) % py;
  const u = fade(xf), v = fade(yf);
  const a = hash(x0, y0, s), b = hash(x1, y0, s), c = hash(x0, y1, s), d = hash(x1, y1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/** fBm in [0,1]; x,y in lattice units of base period p (tileable when tile spans exactly p) */
function fbm(x: number, y: number, p: number, oct: number, s: number, gain = 0.5): number {
  let sum = 0, amp = 1, tot = 0, f = 1;
  for (let o = 0; o < oct; o++) {
    sum += vnoise(x * f, y * f, p * f, p * f, s + o * 131) * amp;
    tot += amp; amp *= gain; f *= 2;
  }
  return sum / tot;
}

// ---------------------------------------------------------------- helpers
interface Ctx {
  P: PatternParams; S: number; R: () => number; cols: [number, number, number][];
  per: number; // base lattice period (features across tile)
  oct: number;
  warp: number;
}

function shapeMul(P: PatternParams, layer: number) {
  switch (P.shapeSize) {
    case 'small': return 1.9;
    case 'large': return 0.6;
    case 'mixed': return [0.7, 1.2, 1.8, 0.9, 1.5][layer % 5];
    default: return 1;
  }
}

function makeCtx(P: PatternParams, S: number): Ctx {
  const R = rng(P.seed * 7919 + 17);
  const cols = adjustContrast(P.colors.length ? P.colors : ['#556b2f', '#3b2f1e'], P.contrast).map(hexToRgb);
  const per = Math.max(1, Math.round(4 / Math.max(0.15, P.scale)));
  return { P, S, R, cols, per, oct: 1 + Math.round(P.detail * 5), warp: P.randomness };
}

function adjustContrast(colors: string[], c: number): string[] {
  if (!c) return colors;
  const m = colors.reduce((s, h) => s + luma(h), 0) / colors.length;
  return colors.map((h) => {
    const [r, g, b] = hexToRgb(h);
    const k = 1 + c;
    const f = (v: number) => clamp(m + (v - m) * k + (v - luma(h)) * 0, 0, 255);
    const toHex = (v: number) => Math.round(v).toString(16).padStart(2, '0');
    return '#' + toHex(f(r)) + toHex(f(g)) + toHex(f(b));
  });
}

/** quantile threshold so that `coverage` of the field lies above it */
function quantile(field: (x: number, y: number) => number, coverage: number, R: () => number): number {
  const N = 3000, v = new Float32Array(N);
  for (let i = 0; i < N; i++) v[i] = field(R(), R());
  v.sort();
  return v[Math.min(N - 1, Math.max(0, Math.floor((1 - coverage) * N)))];
}

function smooth(e0: number, e1: number, x: number) {
  if (e1 <= e0) return x >= e0 ? 1 : 0;
  const t = clamp((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
}

type Field = (u: number, v: number) => number; // u,v in [0,1) tile space

function layerField(c: Ctx, layer: number, aniso = 1): Field {
  const p = Math.max(1, Math.round(c.per * shapeMul(c.P, layer)));
  const s = c.P.seed * 31 + layer * 977;
  const wp = Math.max(1, Math.round(p / 2));
  const wa = c.warp * 0.9;
  const px = Math.max(1, Math.round(p * aniso));
  return (u, v) => {
    let x = u * px, y = v * p;
    if (wa > 0) {
      x += (fbm(u * wp, v * wp, wp, 3, s + 5) - 0.5) * wa * 2 * px / wp;
      y += (fbm(u * wp, v * wp, wp, 3, s + 9) - 0.5) * wa * 2 * p / wp;
    }
    if (aniso === 1) return fbm(x, y, p, c.oct, s);
    // anisotropic: separate periods
    let sum = 0, amp = 1, tot = 0, f = 1;
    for (let o = 0; o < c.oct; o++) { sum += vnoise(x * f, y * f, px * f, p * f, s + o * 131) * amp; tot += amp; amp *= 0.5; f *= 2; }
    return sum / tot;
  };
}

// index map with soft weights -> rgba
class Canvas {
  data: Uint8ClampedArray;
  constructor(public w: number, public h: number) { this.data = new Uint8ClampedArray(w * h * 4); for (let i = 3; i < this.data.length; i += 4) this.data[i] = 255; }
  fill(c: number[]) { for (let i = 0; i < this.w * this.h; i++) { const o = i * 4; this.data[o] = c[0]; this.data[o + 1] = c[1]; this.data[o + 2] = c[2]; this.data[o + 3] = 255; } }
  blend(i: number, c: number[], a: number) {
    if (a <= 0) return;
    const o = i * 4, d = this.data;
    if (a >= 1) { d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; return; }
    d[o] += (c[0] - d[o]) * a; d[o + 1] += (c[1] - d[o + 1]) * a; d[o + 2] += (c[2] - d[o + 2]) * a;
  }
}

function edge(c: Ctx, S: number) {
  // softness in field units; AA minimum ~ 1px
  return Math.max(0.6 / S, c.P.softness * 0.09);
}

// ---------------------------------------------------------------- generators
function layered(c: Ctx, cv: Canvas, opts: { aniso?: number; cell?: number; coverageCurve?: (i: number, n: number) => number } = {}) {
  const { cols, P } = c;
  const W = cv.w, H = cv.h;
  cv.fill(cols[0]);
  const n = cols.length;
  const cell = opts.cell ?? 0;
  for (let li = 1; li < n; li++) {
    const field = layerField(c, li, opts.aniso ?? 1);
    const cov = clamp((opts.coverageCurve ? opts.coverageCurve(li, n) : 0.62 - (li - 1) * (0.42 / Math.max(1, n - 1))) * (0.35 + P.density * 1.1), 0.02, 0.95);
    const q = quantile(field, cov, c.R);
    const e = cell ? 0 : edge(c, W);
    if (cell) {
      const cw = cell;
      const cx = Math.round(W / cw), cy = Math.round(H / cw);
      for (let j = 0; j < cy; j++) for (let i = 0; i < cx; i++) {
        const f = field((i + 0.5) / cx, (j + 0.5) / cy);
        if (f <= q) continue;
        const x0 = Math.floor((i * W) / cx), x1 = Math.floor(((i + 1) * W) / cx);
        const y0 = Math.floor((j * H) / cy), y1 = Math.floor(((j + 1) * H) / cy);
        for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) cv.blend(y * W + x, cols[li], 1);
      }
    } else {
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const f = field(x / W, y / H);
        cv.blend(y * W + x, cols[li], smooth(q - e, q + e, f));
      }
    }
  }
}

/** spot camo: small rounded blobs that clump in larger zones (fine field + coarse cluster field) */
function spots(c: Ctx, cv: Canvas) {
  const { cols, P } = c;
  const W = cv.w, H = cv.h, n = cols.length;
  cv.fill(cols[0]);
  for (let li = 1; li < n; li++) {
    const pf = Math.max(2, Math.round(c.per * 4.5 * shapeMul(P, li)));
    const pc = Math.max(1, Math.round(c.per * 0.9));
    const s = P.seed * 31 + li * 977;
    const wa = c.warp * 0.6;
    const mix = 0.35 + (1 - P.detail) * 0.25; // share of the coarse cluster field
    const field: Field = (u, v) => {
      let x = u * pf, y = v * pf;
      if (wa > 0) {
        const wp = Math.max(1, pf >> 1);
        x += (fbm(u * wp, v * wp, wp, 2, s + 7) - 0.5) * wa * 2.6;
        y += (fbm(u * wp, v * wp, wp, 2, s + 11) - 0.5) * wa * 2.6;
      }
      const fine = fbm(x, y, pf, 2 + Math.round(P.detail * 2), s, 0.42);
      const coarse = fbm(u * pc, v * pc, pc, 2, s + 50);
      return fine * (1 - mix) + coarse * mix;
    };
    const cov = clamp((0.42 - (li - 1) * (0.16 / Math.max(1, n - 2))) * (0.4 + P.density * 1.1), 0.03, 0.9);
    const q = quantile(field, cov, c.R);
    const e = edge(c, W);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) cv.blend(y * W + x, cols[li], smooth(q - e, q + e, field(x / W, y / H)));
  }
}

function flecktarn(c: Ctx, cv: Canvas) {
  const { cols, P, R } = c;
  const W = cv.w, H = cv.h, n = cols.length;
  // soft two-tone background
  cv.fill(cols[0]);
  if (n > 2) {
    const field = layerField(c, 1);
    const q = quantile(field, 0.4, R);
    const e = edge(c, W) + 0.02;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) cv.blend(y * W + x, cols[1], smooth(q - e, q + e, field(x / W, y / H)));
  }
  const first = n > 2 ? 2 : 1;
  const base = (W / Math.max(8, c.per * 13)) * (P.shapeSize === 'small' ? 0.6 : P.shapeSize === 'large' ? 1.6 : 1);
  const area = W * H;
  for (let li = first; li < n; li++) {
    const count = Math.round((area / (base * base * 22)) * (0.2 + P.density * 0.8) * (li === n - 1 ? 0.45 : 1));
    for (let k = 0; k < count; k++) {
      const cx = R() * W, cy = R() * H;
      const dots = 2 + Math.floor(R() * (3 + P.detail * 6));
      for (let d = 0; d < dots; d++) {
        const r = base * (0.45 + R() * 0.8) * (P.shapeSize === 'mixed' ? 0.5 + R() * 1.4 : 1);
        const dx = cx + (R() - 0.5) * base * 3.2 * (0.5 + P.randomness), dy = cy + (R() - 0.5) * base * 3.2 * (0.5 + P.randomness);
        const stretch = 1 + (R() - 0.5) * P.randomness;
        disc(cv, dx, dy, r * stretch, r / stretch, cols[li], P.softness, P.tileable);
      }
    }
  }
}

function disc(cv: Canvas, cx: number, cy: number, rx: number, ry: number, col: number[], soft: number, wrap: boolean) {
  const W = cv.w, H = cv.h;
  const e = Math.max(0.8, soft * Math.min(rx, ry) * 0.8);
  const x0 = Math.floor(cx - rx - e), x1 = Math.ceil(cx + rx + e), y0 = Math.floor(cy - ry - e), y1 = Math.ceil(cy + ry + e);
  for (let y = y0; y <= y1; y++) {
    let yy = y;
    if (wrap) yy = ((y % H) + H) % H; else if (y < 0 || y >= H) continue;
    for (let x = x0; x <= x1; x++) {
      let xx = x;
      if (wrap) xx = ((x % W) + W) % W; else if (x < 0 || x >= W) continue;
      const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry;
      const dist = (Math.sqrt(nx * nx + ny * ny) - 1) * Math.min(rx, ry);
      const a = clamp(0.5 - dist / e);
      cv.blend(yy * W + xx, col, a);
    }
  }
}

function pixel(c: Ctx, cv: Canvas) {
  const { cols, P, R } = c;
  const W = cv.w, H = cv.h, n = cols.length;
  const cells = Math.max(4, Math.round(P.size / Math.max(2, P.pixelSize)));
  let grid = new Uint8Array(cells * cells);
  const weights = cols.map((_, i) => (i === 0 ? 1.4 - P.density * 0.6 : 1));
  const tw = weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < grid.length; i++) {
    let t = R() * tw, k = 0;
    while (k < n - 1 && t > weights[k]) { t -= weights[k]; k++; }
    grid[i] = k;
  }
  const passes = Math.round((1 - P.randomness) * 4);
  for (let p = 0; p < passes; p++) {
    const ng = new Uint8Array(grid.length);
    for (let y = 0; y < cells; y++) for (let x = 0; x < cells; x++) {
      const cnt = new Array(n).fill(0);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) cnt[grid[((y + dy + cells) % cells) * cells + ((x + dx + cells) % cells)]]++;
      let best = grid[y * cells + x], bc = 0;
      cnt.forEach((v, i) => { if (v > bc || (v === bc && R() < 0.5)) { bc = v; best = i; } });
      ng[y * cells + x] = bc >= 4 ? best : grid[y * cells + x];
    }
    grid = ng;
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const gx = Math.floor((x / W) * cells), gy = Math.floor((y / H) * cells);
    cv.blend(y * W + x, cols[grid[gy * cells + gx]], 1);
  }
}

function organic(c: Ctx, cv: Canvas) {
  const { cols, P } = c;
  const W = cv.w, H = cv.h, n = cols.length;
  const field = layerField({ ...c, warp: 0.4 + c.warp * 1.2 }, 0);
  // quantile bands
  const qs: number[] = [];
  for (let k = 1; k < n; k++) qs.push(quantile(field, 1 - k / n, c.R));
  const e = edge(c, W);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const f = field(x / W, y / H);
    const i = y * W + x;
    cv.blend(i, cols[0], 1);
    for (let k = 0; k < qs.length; k++) cv.blend(i, cols[k + 1], smooth(qs[k] - e, qs[k] + e, f));
  }
  void P;
}

function voronoi(c: Ctx, cv: Canvas) {
  const { cols, P, R } = c;
  const W = cv.w, H = cv.h;
  const g = Math.max(2, Math.round(c.per * 1.5 * shapeMul(P, 0)));
  const pts: { x: number; y: number; c: number }[] = [];
  for (let j = 0; j < g; j++) for (let i = 0; i < g; i++) pts.push({ x: (i + 0.5 + (R() - 0.5) * (0.2 + P.randomness)) / g, y: (j + 0.5 + (R() - 0.5) * (0.2 + P.randomness)) / g, c: Math.floor(R() * cols.length) });
  const warp = layerField(c, 9);
  const border = P.detail > 0.5 ? (P.detail - 0.5) * 0.04 : 0;
  const dark = cols.slice().sort((a, b) => a[0] + a[1] + a[2] - (b[0] + b[1] + b[2]))[0];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let u = x / W, v = y / H;
    if (P.randomness > 0) { const wv = (warp(u, v) - 0.5) * P.randomness * 0.25; u += wv; v -= wv; }
    const ci = Math.floor(((u % 1) + 1) % 1 * g), cj = Math.floor(((v % 1) + 1) % 1 * g);
    let d1 = 9, d2 = 9, best = 0;
    for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
      const ii = ((ci + di) % g + g) % g, jj = ((cj + dj) % g + g) % g;
      const p = pts[jj * g + ii];
      const px = p.x + Math.floor((ci + di) / g) * 1 + (ci + di < 0 ? 0 : 0);
      const ox = (ci + di) - ii, oy = (cj + dj) - jj;
      const dx = p.x + ox / g - ((u % 1) + 1) % 1, dy = p.y + oy / g - ((v % 1) + 1) % 1;
      const d = dx * dx + dy * dy;
      void px;
      if (d < d1) { d2 = d1; d1 = d; best = p.c; } else if (d < d2) d2 = d;
    }
    const i = y * W + x;
    cv.blend(i, cols[best], 1);
    if (border > 0 && Math.sqrt(d2) - Math.sqrt(d1) < border) cv.blend(i, dark, 0.8);
  }
}

function geometric(c: Ctx, cv: Canvas) {
  const { cols, P, R } = c;
  const W = cv.w, H = cv.h;
  const kind = P.seed % 4;
  const g = Math.max(2, Math.round(c.per * 2 * shapeMul(P, 0)));
  const map = new Map<string, number>();
  const pick = (k: string) => { let v = map.get(k); if (v === undefined) { v = Math.floor(R() * cols.length); map.set(k, v); } return v; };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = (x / W) * g, v = (y / H) * g;
    let key: string;
    if (kind === 0) { // triangles
      const i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j;
      key = `${i % g},${j % g},${fu > fv ? 1 : 0}`;
    } else if (kind === 1) { // diagonal stripes
      const s = Math.floor(((u + v) % g + g) % g * (P.detail * 2 + 1));
      key = `s${s}`;
    } else if (kind === 2) { // hex-ish offset bricks
      const j = Math.floor(v), off = j % 2 ? 0.5 : 0, i = Math.floor(u + off);
      key = `${((i % g) + g) % g},${j % g}`;
    } else { // chevrons
      const j = Math.floor(v * 2 + Math.abs(((u % 2) + 2) % 2 - 1) * 2);
      key = `c${((j % (g * 2)) + g * 2) % (g * 2)}`;
    }
    cv.blend(y * W + x, cols[pick(key)], 1);
  }
}

function gradientNoise(c: Ctx, cv: Canvas) {
  const { cols } = c;
  const W = cv.w, H = cv.h, n = cols.length;
  const field = layerField(c, 0);
  const sorted = cols.slice().sort((a, b) => a[0] + a[1] + a[2] - (b[0] + b[1] + b[2]));
  const q0 = quantile(field, 0.98, c.R), q1 = quantile(field, 0.02, c.R);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const f = clamp((field(x / W, y / H) - q0) / Math.max(1e-6, q1 - q0));
    const t = f * (n - 1), k = Math.min(n - 2, Math.floor(t)), fr = t - k;
    const a = sorted[k], b = sorted[Math.min(n - 1, k + 1)];
    const i = y * W + x;
    cv.blend(i, [a[0] + (b[0] - a[0]) * fr, a[1] + (b[1] - a[1]) * fr, a[2] + (b[2] - a[2]) * fr], 1);
  }
}

function tiger(c: Ctx, cv: Canvas) {
  const { cols, P } = c;
  const W = cv.w, H = cv.h, n = cols.length;
  cv.fill(cols[0]);
  const freq = Math.max(1, Math.round(c.per * 1.5 * shapeMul(P, 0)));
  for (let li = 1; li < n; li++) {
    const warp = layerField(c, li);
    const th = 1 - (0.15 + P.density * 0.35) * (1 - (li - 1) * 0.25);
    const e = Math.max(0.02, P.softness * 0.2);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const u = x / W, v = y / H;
      const s = Math.sin((v * freq + (warp(u, v) - 0.5) * (1 + P.randomness * 3) + li * 0.37) * Math.PI * 2);
      const a = smooth(th - e, th + e, s * 0.5 + 0.5 + (warp(v, u) - 0.5) * 0.3);
      cv.blend(y * W + x, cols[li], a);
    }
  }
}

function grain(cv: Canvas, P: PatternParams) {
  if (P.grain <= 0) return;
  const W = cv.w, H = cv.h, d = cv.data, k = P.grain * 22;
  const weave = Math.max(2, Math.round(W / 256));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const o = (y * W + x) * 4;
    const nse = (hash(x, y, P.seed) - 0.5) * k;
    const wv = ((Math.floor(x / weave) + Math.floor(y / weave)) % 2 ? 1 : -1) * k * 0.25;
    const v = nse + wv;
    d[o] += v; d[o + 1] += v; d[o + 2] += v;
  }
}

function symmetry2(img: Img, s: PatternParams['symmetry']) {
  const c = new Canvas(img.w, img.h); c.data = img.data; symmetry(c, s);
}

function symmetry(cv: Canvas, s: PatternParams['symmetry']) {
  if (s === 'none') return;
  const W = cv.w, H = cv.h, d = cv.data;
  if (s === 'x' || s === 'xy') for (let y = 0; y < H; y++) for (let x = W >> 1; x < W; x++) {
    const a = (y * W + x) * 4, b = (y * W + (W - 1 - x)) * 4;
    d[a] = d[b]; d[a + 1] = d[b + 1]; d[a + 2] = d[b + 2];
  }
  if (s === 'y' || s === 'xy') for (let y = H >> 1; y < H; y++) for (let x = 0; x < W; x++) {
    const a = (y * W + x) * 4, b = ((H - 1 - y) * W + x) * 4;
    d[a] = d[b]; d[a + 1] = d[b + 1]; d[a + 2] = d[b + 2];
  }
}

export const STYLES: { id: PatternStyle; name: string }[] = [
  { id: 'camo', name: 'Camouflage' },
  { id: 'woodland', name: 'Woodland' },
  { id: 'flecktarn', name: 'Flecktarn-inspiriert' },
  { id: 'spots', name: 'Punkt-/Fleckentarn' },
  { id: 'digital', name: 'Digital' },
  { id: 'pixel', name: 'Pixel' },
  { id: 'organic', name: 'Organische Flecken' },
  { id: 'abstract', name: 'Abstrakt' },
  { id: 'geometric', name: 'Geometrisch' },
  { id: 'noise', name: 'Zufällige Textur' },
  { id: 'tiger', name: 'Tiger / Streifen' },
  { id: 'brush', name: 'Brushstroke' },
  { id: 'custom', name: 'Benutzerdefiniert' },
  { id: 'image', name: 'Eigenes Bild' },
];

/**
 * Render a pattern tile. `res` = output pixel size (may differ from P.size for previews;
 * features are defined relative to the tile so they look identical at any resolution).
 */
export function generate(P: PatternParams, res = P.size): Img {
  const S = Math.max(16, Math.round(res));
  if (P.style === 'image') { const im = imagePattern(P, S); symmetry2(im, P.symmetry); return im; }
  const c = makeCtx(P, S);
  if (!P.tileable) c.per = c.per; // periodic noise is used anyway; non-tileable adds an offset below
  const cv = new Canvas(S, S);
  const scaleToRes = S / P.size;
  switch (P.style) {
    case 'woodland': layered({ ...c, warp: c.warp * 1.3 }, cv, { coverageCurve: (i, n) => 0.55 - (i - 1) * (0.3 / Math.max(1, n - 1)) }); break;
    case 'camo': case 'custom': layered(c, cv); break;
    case 'brush': layered(c, cv, { aniso: 0.3 }); break;
    case 'flecktarn': flecktarn(c, cv); break;
    case 'spots': spots(c, cv); break;
    case 'digital': layered(c, cv, { cell: Math.max(1, P.pixelSize * scaleToRes) }); break;
    case 'pixel': pixel(c, cv); break;
    case 'organic': organic(c, cv); break;
    case 'abstract': voronoi(c, cv); break;
    case 'geometric': geometric(c, cv); break;
    case 'noise': gradientNoise(c, cv); break;
    case 'tiger': tiger(c, cv); break;
  }
  symmetry(cv, P.symmetry);
  grain(cv, P);
  return { w: S, h: S, data: cv.data };
}

export function defaultParams(over: Partial<PatternParams> = {}): PatternParams {
  return {
    style: 'woodland', size: 1024, scale: 1, detail: 0.5, density: 0.5, shapeSize: 'medium',
    randomness: 0.5, contrast: 0, softness: 0.05, symmetry: 'none', tileable: true, seed: 1337,
    colors: ['#6b7a3a', '#3e4a24', '#5a4630', '#1e1f1a'], grain: 0.15, pixelSize: 8, ...over,
  };
}

export function randomParams(seed = Math.floor(Math.random() * 1e6)): PatternParams {
  const R = rng(seed);
  const styles = STYLES.map((s) => s.id).filter((s) => s !== 'custom' && s !== 'image');
  const n = 3 + Math.floor(R() * 3);
  const hueBase = R() * 360;
  const colors = Array.from({ length: n }, (_, i) => {
    const h = (hueBase + (R() - 0.5) * 80 + i * 12) % 360;
    const s = 15 + R() * 45, l = 12 + (i / (n - 1)) * 45 + R() * 10;
    return hsl(h, s, l);
  }).reverse();
  return defaultParams({
    style: styles[Math.floor(R() * styles.length)], scale: 0.6 + R() * 1.6, detail: R(), density: 0.25 + R() * 0.6,
    shapeSize: (['small', 'medium', 'large', 'mixed'] as const)[Math.floor(R() * 4)], randomness: R(),
    softness: R() * 0.2, seed: Math.floor(R() * 99999), colors, grain: R() * 0.3, pixelSize: [4, 6, 8, 12, 16][Math.floor(R() * 5)],
  });
}

function hsl(h: number, s: number, l: number) {
  s /= 100; l /= 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const x = (v: number) => Math.round(v * 255).toString(16).padStart(2, '0');
  return '#' + x(f(0)) + x(f(8)) + x(f(4));
}
