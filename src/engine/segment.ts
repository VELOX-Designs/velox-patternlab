// Smart color segmentation: k-means++ in CIELAB with detail refinement,
// soft boundary labeling and pipette (tolerance) groups.
import { Lab, rgbToLab, labToHex, colorName, rng, uid } from './color';
import type { ColorGroup } from './types';

export interface Img { w: number; h: number; data: Uint8ClampedArray }

export interface LabImage { w: number; h: number; lab: Float32Array; alpha: Uint8Array; feat?: Float32Array; featShade?: number }

/**
 * Clustering feature space. shade 0 = plain CIELAB, 1 = mostly ignore light/shadow:
 * lightness is down-weighted and chroma normalised by lightness, so a shaded (darker)
 * area of the same paint lands in the same group.
 */
export function ensureFeatures(li: LabImage, shade: number): Float32Array {
  if (li.feat && li.featShade === shade) return li.feat;
  const n = li.w * li.h, lab = li.lab;
  const f = new Float32Array(n * 3);
  const lw = 1 - 0.75 * shade;
  for (let i = 0; i < n; i++) {
    const L = lab[i * 3];
    const s = 1 + (52 / Math.max(L, 14) - 1) * shade;
    f[i * 3] = L * lw; f[i * 3 + 1] = lab[i * 3 + 1] * s; f[i * 3 + 2] = lab[i * 3 + 2] * s;
  }
  li.feat = f; li.featShade = shade;
  return f;
}
const featOf = (li: LabImage) => li.feat ?? ensureFeatures(li, 0);

export function toLabImage(img: Img): LabImage {
  const n = img.w * img.h;
  const lab = new Float32Array(n * 3);
  const alpha = new Uint8Array(n);
  const d = img.data;
  // cache: many textures repeat colors exactly
  const cache = new Map<number, number>();
  const tmp = new Float32Array(3);
  const store: number[] = [];
  for (let i = 0; i < n; i++) {
    const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2];
    alpha[i] = d[i * 4 + 3];
    const key = (r << 16) | (g << 8) | b;
    let at = cache.get(key);
    if (at === undefined) {
      if (cache.size < 200000) {
        rgbToLab(r, g, b, tmp, 0);
        at = store.length;
        store.push(tmp[0], tmp[1], tmp[2]);
        cache.set(key, at);
      } else {
        rgbToLab(r, g, b, lab, i * 3);
        continue;
      }
    }
    lab[i * 3] = store[at]; lab[i * 3 + 1] = store[at + 1]; lab[i * 3 + 2] = store[at + 2];
  }
  return { w: img.w, h: img.h, lab, alpha };
}

const d2 = (a: ArrayLike<number>, ai: number, b: ArrayLike<number>, bi: number) => {
  const x = a[ai] - b[bi], y = a[ai + 1] - b[bi + 1], z = a[ai + 2] - b[bi + 2];
  return x * x + y * y + z * z;
};

function sample(li: LabImage, max: number, filter?: (i: number) => boolean): Float32Array {
  const n = li.w * li.h;
  const idx: number[] = [];
  const step = Math.max(1, Math.floor(n / (max * 1.5)));
  for (let i = 0; i < n; i += step) if (li.alpha[i] > 8 && (!filter || filter(i))) idx.push(i);
  const out = new Float32Array(idx.length * 3);
  const f = featOf(li);
  idx.forEach((p, j) => { out[j * 3] = f[p * 3]; out[j * 3 + 1] = f[p * 3 + 1]; out[j * 3 + 2] = f[p * 3 + 2]; });
  return out;
}

/** k-means++ on Lab samples. detail = add centroids for far-away small colors. */
export function kmeans(pts: Float32Array, k: number, seed = 7, detail = true, iters = 14): Lab[] {
  const m = pts.length / 3;
  if (m === 0) return [];
  k = Math.max(1, Math.min(k, m));
  const r = rng(seed);
  const cents: number[] = [];
  const first = Math.floor(r() * m);
  cents.push(pts[first * 3], pts[first * 3 + 1], pts[first * 3 + 2]);
  const dist = new Float32Array(m).fill(Infinity);
  while (cents.length / 3 < k) {
    const c = cents.length - 3;
    let sum = 0;
    for (let i = 0; i < m; i++) { const dd = d2(pts, i * 3, cents, c); if (dd < dist[i]) dist[i] = dd; sum += dist[i]; }
    let t = r() * sum, pick = 0;
    for (let i = 0; i < m; i++) { t -= dist[i]; if (t <= 0) { pick = i; break; } }
    cents.push(pts[pick * 3], pts[pick * 3 + 1], pts[pick * 3 + 2]);
  }
  const assign = new Int32Array(m);
  const run = (count: number) => {
    for (let it = 0; it < count; it++) {
      const K = cents.length / 3;
      const acc = new Float64Array(K * 4);
      for (let i = 0; i < m; i++) {
        let best = 0, bd = Infinity;
        for (let c = 0; c < K; c++) { const dd = d2(pts, i * 3, cents, c * 3); if (dd < bd) { bd = dd; best = c; } }
        assign[i] = best;
        acc[best * 4] += pts[i * 3]; acc[best * 4 + 1] += pts[i * 3 + 1]; acc[best * 4 + 2] += pts[i * 3 + 2]; acc[best * 4 + 3]++;
      }
      for (let c = 0; c < K; c++) if (acc[c * 4 + 3] > 0) {
        cents[c * 3] = acc[c * 4] / acc[c * 4 + 3]; cents[c * 3 + 1] = acc[c * 4 + 1] / acc[c * 4 + 3]; cents[c * 3 + 2] = acc[c * 4 + 2] / acc[c * 4 + 3];
      }
    }
  };
  run(iters);
  if (detail) {
    // farthest-point refinement keeps small but distinct details (stitching, logos, highlights)
    for (let extra = 0; extra < 3; extra++) {
      const K = cents.length / 3;
      let far = -1, fd = 0;
      for (let i = 0; i < m; i++) { const dd = d2(pts, i * 3, cents, assign[i] * 3); if (dd > fd) { fd = dd; far = i; } }
      if (far < 0 || Math.sqrt(fd) < 14) break;
      // only if enough pixels are near this outlier (not single noise pixels)
      let near = 0;
      for (let i = 0; i < m; i++) if (d2(pts, i * 3, pts, far * 3) < 64) near++;
      if (near < m * 0.002) break;
      cents.push(pts[far * 3], pts[far * 3 + 1], pts[far * 3 + 2]);
      run(4);
      if (cents.length / 3 !== K + 1) break;
    }
  }
  const out: Lab[] = [];
  for (let c = 0; c < cents.length; c += 3) out.push([cents[c], cents[c + 1], cents[c + 2]]);
  return out;
}

export function makeGroup(centroids: Lab[], extra: Partial<ColorGroup> = {}): ColorGroup {
  const mean = centroids[0] ?? extra.mean ?? [50, 0, 0];
  const hex = labToHex(mean);
  return {
    id: uid(), name: colorName(hex), kind: 'cluster', centroids, mean, orig: hex, share: 0,
    target: null, enabled: true, brightness: 0, saturation: 0, contrast: 0, hue: 0, ...extra,
  };
}

export function detectGroups(li: LabImage, k: number, seed: number, detail: boolean, shade = 0): ColorGroup[] {
  ensureFeatures(li, shade);
  const pts = sample(li, 60000);
  const cents = kmeans(pts, k, seed, detail);
  const groups = cents.map((c) => makeGroup([c]));
  return finalize(li, groups);
}

/** Labels for each pixel: primary + secondary group and primary weight (soft edges). */
export interface Labels { l1: Uint16Array; l2: Uint16Array; w: Uint8Array }
export const NONE = 0xffff;

export function labelPixels(li: LabImage, groups: ColorGroup[], soft = 6): Labels {
  const n = li.w * li.h;
  const l1 = new Uint16Array(n), l2 = new Uint16Array(n), w = new Uint8Array(n);
  const cents: number[] = [], owner: number[] = [];
  const picks: { g: number; lab: Lab; tol2: number }[] = [];
  groups.forEach((g, gi) => {
    if (g.kind === 'pick' && g.pickLab) picks.push({ g: gi, lab: g.pickLab, tol2: (g.tol ?? 15) ** 2 });
    else if (g.twinOf) return;
    else g.centroids.forEach((c) => { cents.push(c[0], c[1], c[2]); owner.push(gi); });
  });
  const K = owner.length;
  const lab = li.lab;
  const feat = featOf(li);
  let pL = NaN, pA = NaN, pB = NaN, c1 = NONE, c2 = NONE, cw = 255;
  for (let i = 0; i < n; i++) {
    if (li.alpha[i] <= 8) { l1[i] = NONE; l2[i] = NONE; w[i] = 255; continue; }
    const o = i * 3;
    // tiny memo for runs of identical colors
    if (lab[o] === pL && lab[o + 1] === pA && lab[o + 2] === pB) { l1[i] = c1; l2[i] = c2; w[i] = cw; continue; }
    let pg = -1;
    for (let p = 0; p < picks.length; p++) {
      const pk = picks[p];
      const x = lab[o] - pk.lab[0], y = lab[o + 1] - pk.lab[1], z = lab[o + 2] - pk.lab[2];
      if (x * x + y * y + z * z <= pk.tol2) { pg = pk.g; break; }
    }
    if (pg >= 0 || K === 0) {
      c1 = pg >= 0 ? pg : NONE; c2 = c1; cw = 255;
    } else {
      let b1 = 0, b2 = -1, d1 = Infinity, dd2 = Infinity;
      for (let c = 0; c < K; c++) {
        const dd = d2(feat, o, cents, c * 3);
        if (dd < d1) { if (owner[c] !== owner[b1]) { dd2 = d1; b2 = b1; } d1 = dd; b1 = c; }
        else if (dd < dd2 && owner[c] !== owner[b1]) { dd2 = dd; b2 = c; }
      }
      c1 = owner[b1];
      if (b2 < 0 || soft <= 0) { c2 = c1; cw = 255; }
      else {
        c2 = owner[b2];
        const s1 = Math.sqrt(d1), s2 = Math.sqrt(dd2);
        const t = 0.5 + (s2 - s1) / (2 * soft);
        cw = t >= 1 ? 255 : Math.round(t * 255);
      }
    }
    pL = lab[o]; pA = lab[o + 1]; pB = lab[o + 2];
    l1[i] = c1; l2[i] = c2; w[i] = cw;
  }
  splitBackground(li, groups, l1, l2);
  return { l1, l2, w };
}

/**
 * Background = large connected areas of the background color (or ones touching the image border).
 * Small areas of the same color inside the UV islands (camo spots) go to the twin group.
 */
function splitBackground(li: LabImage, groups: ColorGroup[], l1: Uint16Array, l2: Uint16Array) {
  const gb = groups.findIndex((g) => g.background);
  if (gb < 0) return;
  const gt = groups.findIndex((g) => g.twinOf === groups[gb].id);
  if (gt < 0) return;
  const W = li.w, H = li.h, n = W * H;
  const minArea = Math.max(64, n * 0.004);
  const state = new Uint8Array(n); // 0 = unvisited, 1 = background, 2 = inner
  const stack = new Int32Array(n);
  for (let s0 = 0; s0 < n; s0++) {
    if (state[s0] || l1[s0] !== gb) continue;
    let sp = 0, len = 0, border = false;
    stack[sp++] = s0; state[s0] = 3;
    // stack doubles as list of component pixels: grow region with a separate read index
    let rd = 0;
    len = 1;
    const comp: number[] = [];
    while (rd < sp) {
      const i = stack[rd++];
      comp.push(i);
      const x = i % W;
      if (x === 0 || x === W - 1 || i < W || i >= n - W) border = true;
      const nb = [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i >= W ? i - W : -1, i < n - W ? i + W : -1];
      for (const j of nb) if (j >= 0 && !state[j] && l1[j] === gb) { state[j] = 3; stack[sp++] = j; len++; }
    }
    const v = border || len >= minArea ? 1 : 2;
    for (const i of comp) state[i] = v;
  }
  for (let i = 0; i < n; i++) {
    if (l1[i] === gb && state[i] === 2) l1[i] = gt;
    if (l2[i] === gb && state[i] !== 1) l2[i] = gt;
  }
}

/** Recompute mean color / share of each group from the actual pixels. */
export function finalize(li: LabImage, groups: ColorGroup[]): ColorGroup[] {
  const lb = labelPixels(li, groups, 0);
  const acc = new Float64Array(groups.length * 4);
  let total = 0;
  for (let i = 0; i < lb.l1.length; i++) {
    const g = lb.l1[i];
    if (g === NONE) continue;
    total++;
    acc[g * 4] += li.lab[i * 3]; acc[g * 4 + 1] += li.lab[i * 3 + 1]; acc[g * 4 + 2] += li.lab[i * 3 + 2]; acc[g * 4 + 3]++;
  }
  // border statistics: the group covering most of the image frame is usually the empty UV background
  const border = new Float64Array(groups.length);
  let bt = 0;
  const W = li.w, H = li.h;
  const bpx = (x: number, y: number) => { const g = lb.l1[y * W + x]; bt++; if (g !== NONE) border[g]++; };
  for (let x = 0; x < W; x += 2) { bpx(x, 0); bpx(x, H - 1); }
  for (let y = 0; y < H; y += 2) { bpx(0, y); bpx(W - 1, y); }
  const out = groups.map((g, gi) => {
    const c = acc[gi * 4 + 3];
    if (!c) return { ...g, share: 0 };
    const mean: Lab = [acc[gi * 4] / c, acc[gi * 4 + 1] / c, acc[gi * 4 + 2] / c];
    const hex = labToHex(mean);
    const share = c / Math.max(1, total);
    const background = g.kind === 'cluster' && !g.twinOf && border[gi] / Math.max(1, bt) > 0.55 && share > 0.08;
    return { ...g, mean, orig: hex, share, background, name: g.renamed ? g.name : background ? 'Hintergrund' : colorName(hex) };
  });
  const bgG = out.find((g) => g.background);
  if (bgG && !out.some((g) => g.twinOf === bgG.id) && !groups.some((g) => g.twinOf)) {
    return finalize(li, [...out, makeGroup([], { twinOf: bgG.id, mean: bgG.mean })]);
  }
  // a twin whose background vanished becomes useless
  const alive = new Set(out.filter((g) => g.background).map((g) => g.id));
  const sorted = out.filter((g) => (g.share > 0 || g.kind === 'pick') && (!g.twinOf || alive.has(g.twinOf))).sort((a, b) => (a.kind === 'pick' ? -1 : 0) - (b.kind === 'pick' ? -1 : 0) || b.share - a.share);
  dedupeNames(sorted);
  return sorted;
}

function dedupeNames(groups: ColorGroup[]) {
  const seen = new Map<string, number>();
  for (const g of groups) {
    if (g.renamed) continue;
    const base = g.name.replace(/ \d+$/, '');
    const n = (seen.get(base) ?? 0) + 1;
    if (g.background) { seen.set(base, n); continue; }
    seen.set(base, n);
    g.name = n > 1 ? `${base} ${n}` : base;
  }
}

export function mergeGroups(li: LabImage, groups: ColorGroup[], ids: string[]): ColorGroup[] {
  const sel = groups.filter((g) => ids.includes(g.id) && g.kind === 'cluster');
  if (sel.length < 2) return groups;
  const keep = sel[0];
  const merged: ColorGroup = { ...keep, centroids: sel.flatMap((g) => g.centroids) };
  return finalize(li, groups.filter((g) => !ids.includes(g.id) || g.id === keep.id).map((g) => (g.id === keep.id ? merged : g)));
}

export function splitGroup(li: LabImage, groups: ColorGroup[], id: string, parts = 2): ColorGroup[] {
  const gi = groups.findIndex((g) => g.id === id);
  if (gi < 0) return groups;
  const lb = labelPixels(li, groups, 0);
  const pts = sample(li, 30000, (i) => lb.l1[i] === gi);
  if (pts.length < 6) return groups;
  const cents = kmeans(pts, parts, 11, false, 18);
  if (cents.length < 2) return groups;
  const repl = cents.map((c) => makeGroup([c]));
  return finalize(li, [...groups.slice(0, gi), ...repl, ...groups.slice(gi + 1)]);
}

export function pickGroup(li: LabImage, groups: ColorGroup[], x: number, y: number, tol: number): ColorGroup[] {
  const i = (Math.floor(y) * li.w + Math.floor(x));
  if (i < 0 || i >= li.w * li.h) return groups;
  const lab: Lab = [li.lab[i * 3], li.lab[i * 3 + 1], li.lab[i * 3 + 2]];
  const g = makeGroup([lab], { kind: 'pick', pickLab: lab, tol, name: 'Pipette' });
  g.renamed = false;
  return finalize(li, [g, ...groups]);
}

export function extractPalette(img: Img, n: number, seed = 3): string[] {
  const li = toLabImage(img);
  const cents = kmeans(sample(li, 30000), n, seed, false);
  return cents.sort((a, b) => a[0] - b[0]).map((c) => labToHex(c));
}
