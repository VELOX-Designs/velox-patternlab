// Recolor engine: per-group color transfer in CIELAB that keeps each pixel's
// offset from its group mean (texture, grain, lighting), plus pattern transfer.
import { Lab, hexToLab, labToRgb } from './color';
import type { ColorGroup, ApplySettings } from './types';
import { LabImage, Labels, NONE, Img } from './segment';

interface Transfer { id: boolean; M: Lab; T: Lab; kL: number; kC: number; cos: number; sin: number; pat: boolean }

export function groupTarget(g: ColorGroup): Lab {
  const base = g.target ? hexToLab(g.target) : [...g.mean] as Lab;
  let [L, a, b] = base;
  if (g.hue) {
    const r = (g.hue * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
    [a, b] = [a * c - b * s, a * s + b * c];
  }
  if (g.saturation) { const k = Math.max(0, 1 + g.saturation / 100); a *= k; b *= k; }
  if (g.brightness) L = Math.max(0, Math.min(100, L + g.brightness * 0.5));
  return [L, a, b];
}

export const groupChanged = (g: ColorGroup) =>
  g.enabled && (g.target !== null || g.brightness !== 0 || g.saturation !== 0 || g.contrast !== 0 || g.hue !== 0);

function transfers(groups: ColorGroup[], apply?: ApplySettings | null): Transfer[] {
  return groups.map((g) => {
    const M = g.mean, T = groupTarget(g);
    const pat = !!apply?.enabled && g.enabled && (apply.groups.length === 0 ? !g.background : apply.groups.includes(g.id));
    let ang = (g.hue * Math.PI) / 180, kc = 1 + (g.saturation > 0 ? g.saturation / 200 : g.saturation / 100);
    if (g.target) {
      const cm = Math.hypot(M[1], M[2]), ct = Math.hypot(T[1], T[2]);
      if (cm > 4 && ct > 4) { ang = Math.atan2(T[2], T[1]) - Math.atan2(M[2], M[1]); kc *= Math.max(0.4, Math.min(1.6, ct / cm)); }
      else if (ct <= 4) kc *= 0.5;
    }
    return {
      id: !groupChanged(g), M, T, pat,
      kL: Math.max(0, 1 + g.contrast / 100), kC: Math.max(0, kc) * Math.max(0.2, 1 + g.contrast / 200),
      cos: Math.cos(ang), sin: Math.sin(ang),
    };
  });
}

export interface PatternSource { w: number; h: number; lab: Float32Array; alpha?: Uint8Array }

export interface RenderOpts {
  li: LabImage;
  src: Uint8ClampedArray;
  labels: Labels;
  groups: ColorGroup[];
  mask?: { data: Uint8Array; w: number; h: number; invert: boolean } | null;
  pattern?: PatternSource | null;
  apply?: ApplySettings | null;
  /** render width / original image width (for pattern scale) */
  f?: number;
  opacity?: number;
}

export function render(o: RenderOpts): Uint8ClampedArray {
  const { li, src, labels, groups } = o;
  const W = li.w, H = li.h, n = W * H;
  const out = new Uint8ClampedArray(n * 4);
  const tr = transfers(groups, o.apply);
  const lab = li.lab;
  const { l1, l2, w } = labels;
  const pat = o.pattern && o.apply?.enabled ? o.pattern : null;
  const ap = o.apply!;
  const f = o.f ?? 1;
  const opacity = o.opacity ?? 1;
  const mask = o.mask;
  const mx = mask ? mask.w / W : 0, my = mask ? mask.h / H : 0;
  const rot = pat ? (ap.rotation * Math.PI) / 180 : 0;
  const rc = Math.cos(rot), rs = Math.sin(rot);
  const ps = pat ? 1 / Math.max(0.01, ap.scale * f) : 1;
  const cxp = pat ? (ap.offsetX ?? 0.5) * W : 0, cyp = pat ? (ap.offsetY ?? 0.5) * H : 0;
  const tile = ap?.tile !== false;
  const rgb = [0, 0, 0];
  const anyChange = tr.some((t) => !t.id || t.pat);

  for (let y = 0, i = 0; y < H; y++) {
    for (let x = 0; x < W; x++, i++) {
      const o4 = i * 4;
      const g1 = l1[i];
      const A = src[o4 + 3];
      out[o4 + 3] = A * opacity;
      if (g1 === NONE || !anyChange) { out[o4] = src[o4]; out[o4 + 1] = src[o4 + 1]; out[o4 + 2] = src[o4 + 2]; continue; }
      const g2 = l2[i];
      const wt = w[i] / 255;
      const t1 = tr[g1], t2 = tr[g2];
      if (t1.id && !t1.pat && (wt === 1 || (t2.id && !t2.pat))) { out[o4] = src[o4]; out[o4 + 1] = src[o4 + 1]; out[o4 + 2] = src[o4 + 2]; continue; }
      let m = 1;
      if (mask) {
        const mv = mask.data[Math.min(mask.h - 1, (y * my) | 0) * mask.w + Math.min(mask.w - 1, (x * mx) | 0)] / 255;
        m = mask.invert ? 1 - mv : mv;
        if (m <= 0) { out[o4] = src[o4]; out[o4 + 1] = src[o4 + 1]; out[o4 + 2] = src[o4 + 2]; continue; }
      }
      const o3 = i * 3;
      const PL = lab[o3], Pa = lab[o3 + 1], Pb = lab[o3 + 2];
      let L = 0, a = 0, b = 0;
      // pattern sample (shared by both groups)
      let CL = 0, Ca = 0, Cb = 0, CA = 0;
      if (pat && (t1.pat || t2.pat)) {
        const dx = x - cxp, dy = y - cyp;
        const u = Math.floor((dx * rc + dy * rs) * ps + pat.w / 2), v = Math.floor((-dx * rs + dy * rc) * ps + pat.h / 2);
        if (tile || (u >= 0 && v >= 0 && u < pat.w && v < pat.h)) {
          const px = ((u % pat.w) + pat.w) % pat.w, py = ((v % pat.h) + pat.h) % pat.h;
          const q = py * pat.w + px;
          CL = pat.lab[q * 3]; Ca = pat.lab[q * 3 + 1]; Cb = pat.lab[q * 3 + 2];
          CA = pat.alpha ? pat.alpha[q] / 255 : 1;
        }
      }
      for (let k = 0; k < 2; k++) {
        const t = k === 0 ? t1 : t2;
        const kw = k === 0 ? wt : 1 - wt;
        if (kw <= 0) continue;
        let rL: number, ra: number, rb: number;
        if (t.id) { rL = PL; ra = Pa; rb = Pb; }
        else {
          const dL = PL - t.M[0], da = Pa - t.M[1], db = Pb - t.M[2];
          rL = t.T[0] + dL * t.kL;
          ra = t.T[1] + (da * t.cos - db * t.sin) * t.kC;
          rb = t.T[2] + (da * t.sin + db * t.cos) * t.kC;
        }
        if (t.pat && pat && CA > 0) {
          const it = ap.intensity * CA;
          const dL = PL - t.M[0], da = Pa - t.M[1], db = Pb - t.M[2];
          const pL = CL + dL * ap.shading, pa = Ca + da * 0.25, pb = Cb + db * 0.25;
          rL += (pL - rL) * it; ra += (pa - ra) * it; rb += (pb - rb) * it;
        }
        L += rL * kw; a += ra * kw; b += rb * kw;
      }
      if (m < 1) { L = PL + (L - PL) * m; a = Pa + (a - Pa) * m; b = Pb + (b - Pb) * m; }
      labToRgb(L < 0 ? 0 : L > 100 ? 100 : L, a, b, rgb, 0);
      out[o4] = rgb[0]; out[o4 + 1] = rgb[1]; out[o4 + 2] = rgb[2];
    }
  }
  return out;
}

/** Tile-able pattern image -> Lab source for transfer. */
export function patternSource(img: Img, li: LabImage): PatternSource {
  return { w: img.w, h: img.h, lab: li.lab };
}
