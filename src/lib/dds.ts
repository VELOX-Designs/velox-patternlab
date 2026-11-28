// DDS (DirectDraw Surface) read + write.
// Read: DXT1/BC1, DXT3/BC2, DXT5/BC3, ATI1/BC4, ATI2/BC5, uncompressed 24/32-bit (also DX10 header variants).
// Write: DXT1, DXT5 or uncompressed RGBA, optional mipmaps.
import type { Img } from '../engine/segment';

export interface DdsInfo { format: string; mips: number; w: number; h: number }

const FOURCC = (s: string) => s.charCodeAt(0) | (s.charCodeAt(1) << 8) | (s.charCodeAt(2) << 16) | (s.charCodeAt(3) << 24);

export function isDds(buf: ArrayBuffer) {
  return buf.byteLength > 128 && new DataView(buf).getUint32(0, true) === 0x20534444;
}

export function readDds(buf: ArrayBuffer): { img: Img; info: DdsInfo } {
  const dv = new DataView(buf);
  if (!isDds(buf)) throw new Error('Keine gültige DDS-Datei');
  const h = dv.getUint32(12, true), w = dv.getUint32(16, true);
  const mips = Math.max(1, dv.getUint32(28, true));
  const pfFlags = dv.getUint32(80, true);
  const four = dv.getUint32(84, true);
  let off = 128;
  let fmt = '';
  if (pfFlags & 0x4) {
    if (four === FOURCC('DX10')) {
      const dxgi = dv.getUint32(128, true);
      off = 148;
      fmt = ({ 71: 'DXT1', 72: 'DXT1', 74: 'DXT3', 75: 'DXT3', 77: 'DXT5', 78: 'DXT5', 80: 'BC4', 81: 'BC4', 83: 'BC5', 84: 'BC5', 28: 'RGBA', 29: 'RGBA', 87: 'BGRA', 91: 'BGRA', 98: 'BC7', 99: 'BC7' } as Record<number, string>)[dxgi] ?? 'DXGI ' + dxgi;
    } else {
      fmt = String.fromCharCode(four & 255, (four >> 8) & 255, (four >> 16) & 255, (four >> 24) & 255);
      if (fmt === 'ATI1' || fmt === 'BC4U') fmt = 'BC4';
      if (fmt === 'ATI2' || fmt === 'BC5U') fmt = 'BC5';
    }
  } else if (pfFlags & 0x40) fmt = 'MASK';
  else throw new Error('DDS-Format nicht unterstützt');

  const src = new Uint8Array(buf, off);
  const out = new Uint8ClampedArray(w * h * 4);
  if (fmt === 'DXT1' || fmt === 'DXT3' || fmt === 'DXT5' || fmt === 'BC4' || fmt === 'BC5') decodeBlocks(src, w, h, fmt, out);
  else if (fmt === 'RGBA' || fmt === 'BGRA') {
    for (let i = 0; i < w * h; i++) {
      const o = i * 4;
      out[o] = src[o + (fmt === 'BGRA' ? 2 : 0)]; out[o + 1] = src[o + 1]; out[o + 2] = src[o + (fmt === 'BGRA' ? 0 : 2)]; out[o + 3] = src[o + 3];
    }
  } else if (fmt === 'MASK') {
    const bits = dv.getUint32(88, true);
    const masks = [dv.getUint32(92, true), dv.getUint32(96, true), dv.getUint32(100, true), (pfFlags & 0x1) ? dv.getUint32(104, true) : 0];
    const bpp = bits / 8;
    const shift = (m: number) => { let s = 0; if (!m) return 0; while (!((m >>> s) & 1)) s++; return s; };
    const sh = masks.map(shift), mx = masks.map((m, i) => (m >>> sh[i]) || 1);
    for (let i = 0; i < w * h; i++) {
      let v = 0;
      for (let b = 0; b < bpp; b++) v |= src[i * bpp + b] << (8 * b);
      v >>>= 0;
      for (let c = 0; c < 3; c++) out[i * 4 + c] = Math.round((((v & masks[c]) >>> sh[c]) / mx[c]) * 255);
      out[i * 4 + 3] = masks[3] ? Math.round((((v & masks[3]) >>> sh[3]) / mx[3]) * 255) : 255;
    }
    fmt = bits === 24 ? 'RGB24' : 'RGBA32';
  } else if (fmt === 'BC7') throw new Error('BC7-DDS wird noch nicht unterstützt – bitte als DXT5 (BC3) oder PNG speichern');
  else throw new Error('DDS-Format ' + fmt + ' wird nicht unterstützt');
  return { img: { w, h, data: out }, info: { format: fmt, mips, w, h } };
}

function c565(v: number, o: number[], i: number) {
  const r = (v >> 11) & 31, g = (v >> 5) & 63, b = v & 31;
  o[i] = (r << 3) | (r >> 2); o[i + 1] = (g << 2) | (g >> 4); o[i + 2] = (b << 3) | (b >> 2);
}

function alpha8(src: Uint8Array, p: number, outA: number[]) {
  const a0 = src[p], a1 = src[p + 1];
  const pal = [a0, a1];
  if (a0 > a1) for (let k = 1; k < 7; k++) pal.push(Math.round(((7 - k) * a0 + k * a1) / 7));
  else { for (let k = 1; k < 5; k++) pal.push(Math.round(((5 - k) * a0 + k * a1) / 5)); pal.push(0, 255); }
  // 48 bits of 3-bit indices
  let bits = 0, nb = 0, q = p + 2;
  for (let t = 0; t < 16; t++) {
    if (nb < 3) { bits |= src[q++] << nb; nb += 8; }
    outA[t] = pal[bits & 7]; bits >>>= 3; nb -= 3;
  }
}

function decodeBlocks(src: Uint8Array, w: number, h: number, fmt: string, out: Uint8ClampedArray) {
  const bw = Math.max(1, Math.ceil(w / 4)), bh = Math.max(1, Math.ceil(h / 4));
  const bsize = fmt === 'DXT1' || fmt === 'BC4' ? 8 : 16;
  const col = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  const A: number[] = new Array(16).fill(255), B: number[] = new Array(16).fill(0);
  let p = 0;
  for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++, p += bsize) {
    let cp = p;
    A.fill(255);
    if (fmt === 'BC4' || fmt === 'BC5') {
      alpha8(src, p, A);
      if (fmt === 'BC5') alpha8(src, p + 8, B);
      for (let t = 0; t < 16; t++) {
        const x = bx * 4 + (t & 3), y = by * 4 + (t >> 2);
        if (x >= w || y >= h) continue;
        const o = (y * w + x) * 4;
        if (fmt === 'BC4') { out[o] = out[o + 1] = out[o + 2] = A[t]; }
        else { out[o] = A[t]; out[o + 1] = B[t]; const nx = A[t] / 127.5 - 1, ny = B[t] / 127.5 - 1; out[o + 2] = Math.round((Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny)) * 0.5 + 0.5) * 255); }
        out[o + 3] = 255;
      }
      continue;
    }
    if (fmt === 'DXT3') { for (let t = 0; t < 16; t++) { const v = (src[p + (t >> 1)] >> ((t & 1) * 4)) & 15; A[t] = v * 17; } cp = p + 8; }
    else if (fmt === 'DXT5') { alpha8(src, p, A); cp = p + 8; }
    const c0 = src[cp] | (src[cp + 1] << 8), c1 = src[cp + 2] | (src[cp + 3] << 8);
    c565(c0, col, 0); c565(c1, col, 4); col[3] = col[7] = 255;
    if (c0 > c1 || fmt !== 'DXT1') {
      for (let k = 0; k < 3; k++) { col[8 + k] = (2 * col[k] + col[4 + k]) / 3; col[12 + k] = (col[k] + 2 * col[4 + k]) / 3; }
      col[11] = col[15] = 255;
    } else {
      for (let k = 0; k < 3; k++) { col[8 + k] = (col[k] + col[4 + k]) / 2; col[12 + k] = 0; }
      col[11] = 255; col[15] = 0;
    }
    const idx = src[cp + 4] | (src[cp + 5] << 8) | (src[cp + 6] << 16) | (src[cp + 7] << 24);
    for (let t = 0; t < 16; t++) {
      const x = bx * 4 + (t & 3), y = by * 4 + (t >> 2);
      if (x >= w || y >= h) continue;
      const c = ((idx >>> (t * 2)) & 3) * 4;
      const o = (y * w + x) * 4;
      out[o] = col[c]; out[o + 1] = col[c + 1]; out[o + 2] = col[c + 2];
      out[o + 3] = fmt === 'DXT1' ? col[c + 3] : A[t];
    }
  }
}

// ------------------------------------------------------------------ writing
export type DdsFormat = 'DXT5' | 'DXT1' | 'RGBA';

function to565(r: number, g: number, b: number) {
  return ((Math.round((r * 31) / 255) & 31) << 11) | ((Math.round((g * 63) / 255) & 63) << 5) | (Math.round((b * 31) / 255) & 31);
}

/** encode one 4x4 color block (px = 16*4 rgba) into 8 bytes at out[o] */
function encodeColor(px: Uint8Array, out: Uint8Array, o: number, dxt1Alpha: boolean) {
  // principal axis via covariance (power iteration)
  let mr = 0, mg = 0, mb = 0, n = 0;
  for (let t = 0; t < 16; t++) { if (dxt1Alpha && px[t * 4 + 3] < 128) continue; mr += px[t * 4]; mg += px[t * 4 + 1]; mb += px[t * 4 + 2]; n++; }
  if (!n) { out.fill(0, o, o + 4); out[o] = 0; out[o + 1] = 0; out[o + 2] = 0xff; out[o + 3] = 0xff; out.fill(0xff, o + 4, o + 8); return; }
  mr /= n; mg /= n; mb /= n;
  let crr = 0, cgg = 0, cbb = 0, crg = 0, crb = 0, cgb = 0;
  for (let t = 0; t < 16; t++) {
    if (dxt1Alpha && px[t * 4 + 3] < 128) continue;
    const r = px[t * 4] - mr, g = px[t * 4 + 1] - mg, b = px[t * 4 + 2] - mb;
    crr += r * r; cgg += g * g; cbb += b * b; crg += r * g; crb += r * b; cgb += g * b;
  }
  let vr = 1, vg = 1, vb = 1;
  for (let it = 0; it < 6; it++) {
    const r = crr * vr + crg * vg + crb * vb, g = crg * vr + cgg * vg + cgb * vb, b = crb * vr + cgb * vg + cbb * vb;
    const l = Math.hypot(r, g, b) || 1; vr = r / l; vg = g / l; vb = b / l;
  }
  let lo = Infinity, hi = -Infinity;
  for (let t = 0; t < 16; t++) {
    if (dxt1Alpha && px[t * 4 + 3] < 128) continue;
    const d = (px[t * 4] - mr) * vr + (px[t * 4 + 1] - mg) * vg + (px[t * 4 + 2] - mb) * vb;
    if (d < lo) lo = d; if (d > hi) hi = d;
  }
  // inset a little to reduce error
  const inset = (hi - lo) / 32; lo += inset; hi -= inset;
  const cl = (v: number) => Math.max(0, Math.min(255, v));
  let c0 = to565(cl(mr + vr * hi), cl(mg + vg * hi), cl(mb + vb * hi));
  let c1 = to565(cl(mr + vr * lo), cl(mg + vg * lo), cl(mb + vb * lo));
  const hasTransparent = dxt1Alpha && n < 16;
  if (hasTransparent ? c0 > c1 : c0 < c1) [c0, c1] = [c1, c0];
  if (!hasTransparent && c0 === c1) { if (c1 > 0) c1--; else c0++; }
  const pal: number[] = [];
  const tmp = [0, 0, 0, 0, 0, 0, 0, 0];
  c565(c0, tmp, 0); c565(c1, tmp, 4);
  pal.push(tmp[0], tmp[1], tmp[2], tmp[4], tmp[5], tmp[6]);
  if (!hasTransparent) pal.push((2 * tmp[0] + tmp[4]) / 3, (2 * tmp[1] + tmp[5]) / 3, (2 * tmp[2] + tmp[6]) / 3, (tmp[0] + 2 * tmp[4]) / 3, (tmp[1] + 2 * tmp[5]) / 3, (tmp[2] + 2 * tmp[6]) / 3);
  else pal.push((tmp[0] + tmp[4]) / 2, (tmp[1] + tmp[5]) / 2, (tmp[2] + tmp[6]) / 2);
  let idx = 0;
  for (let t = 0; t < 16; t++) {
    let best = 0;
    if (hasTransparent && px[t * 4 + 3] < 128) best = 3;
    else {
      let bd = Infinity;
      for (let k = 0; k < pal.length / 3; k++) {
        const dr = px[t * 4] - pal[k * 3], dg = px[t * 4 + 1] - pal[k * 3 + 1], db = px[t * 4 + 2] - pal[k * 3 + 2];
        const d = dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11;
        if (d < bd) { bd = d; best = k; }
      }
    }
    idx |= best << (t * 2);
  }
  out[o] = c0 & 255; out[o + 1] = c0 >> 8; out[o + 2] = c1 & 255; out[o + 3] = c1 >> 8;
  out[o + 4] = idx & 255; out[o + 5] = (idx >>> 8) & 255; out[o + 6] = (idx >>> 16) & 255; out[o + 7] = (idx >>> 24) & 255;
}

function encodeAlpha(px: Uint8Array, out: Uint8Array, o: number) {
  let a0 = 0, a1 = 255;
  for (let t = 0; t < 16; t++) { const a = px[t * 4 + 3]; if (a > a0) a0 = a; if (a < a1) a1 = a; }
  out[o] = a0; out[o + 1] = a1;
  const pal = [a0, a1];
  for (let k = 1; k < 7; k++) pal.push(((7 - k) * a0 + k * a1) / 7);
  let bits = 0n;
  for (let t = 0; t < 16; t++) {
    let best = 0, bd = Infinity;
    for (let k = 0; k < 8; k++) { const d = Math.abs(px[t * 4 + 3] - pal[k]); if (d < bd) { bd = d; best = k; } }
    if (a0 === a1) best = 0;
    bits |= BigInt(best) << BigInt(t * 3);
  }
  for (let b = 0; b < 6; b++) out[o + 2 + b] = Number((bits >> BigInt(b * 8)) & 255n);
}

function downsample(img: Img): Img {
  const w = Math.max(1, img.w >> 1), h = Math.max(1, img.h >> 1);
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    for (let c = 0; c < 4; c++) {
      let s = 0;
      for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
        const sx = Math.min(img.w - 1, x * 2 + dx), sy = Math.min(img.h - 1, y * 2 + dy);
        s += img.data[(sy * img.w + sx) * 4 + c];
      }
      out[(y * w + x) * 4 + c] = s / 4;
    }
  }
  return { w, h, data: out };
}

function encodeLevel(img: Img, fmt: DdsFormat): Uint8Array {
  const { w, h, data } = img;
  if (fmt === 'RGBA') {
    const out = new Uint8Array(w * h * 4);
    for (let i = 0; i < w * h; i++) { out[i * 4] = data[i * 4 + 2]; out[i * 4 + 1] = data[i * 4 + 1]; out[i * 4 + 2] = data[i * 4]; out[i * 4 + 3] = data[i * 4 + 3]; }
    return out;
  }
  const bw = Math.max(1, Math.ceil(w / 4)), bh = Math.max(1, Math.ceil(h / 4));
  const bs = fmt === 'DXT1' ? 8 : 16;
  const out = new Uint8Array(bw * bh * bs);
  const px = new Uint8Array(64);
  for (let by = 0, o = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++, o += bs) {
    for (let t = 0; t < 16; t++) {
      const x = Math.min(w - 1, bx * 4 + (t & 3)), y = Math.min(h - 1, by * 4 + (t >> 2));
      const s = (y * w + x) * 4;
      px[t * 4] = data[s]; px[t * 4 + 1] = data[s + 1]; px[t * 4 + 2] = data[s + 2]; px[t * 4 + 3] = data[s + 3];
    }
    if (fmt === 'DXT5') { encodeAlpha(px, out, o); encodeColor(px, out, o + 8, false); }
    else encodeColor(px, out, o, true);
  }
  return out;
}

export function writeDds(img: Img, fmt: DdsFormat, mipmaps: boolean): Blob {
  const levels: Uint8Array[] = [];
  let cur = img;
  levels.push(encodeLevel(cur, fmt));
  if (mipmaps) while (cur.w > 1 || cur.h > 1) { cur = downsample(cur); levels.push(encodeLevel(cur, fmt)); }
  const head = new DataView(new ArrayBuffer(128));
  head.setUint32(0, 0x20534444, true);
  head.setUint32(4, 124, true);
  const compressed = fmt !== 'RGBA';
  head.setUint32(8, 0x1 | 0x2 | 0x4 | 0x1000 | (mipmaps ? 0x20000 : 0) | (compressed ? 0x80000 : 0x8), true);
  head.setUint32(12, img.h, true);
  head.setUint32(16, img.w, true);
  head.setUint32(20, compressed ? levels[0].length : img.w * 4, true);
  head.setUint32(28, levels.length, true);
  head.setUint32(76, 32, true);
  if (compressed) { head.setUint32(80, 0x4, true); head.setUint32(84, FOURCC(fmt), true); }
  else {
    head.setUint32(80, 0x41, true); head.setUint32(88, 32, true);
    head.setUint32(92, 0x00ff0000, true); head.setUint32(96, 0x0000ff00, true); head.setUint32(100, 0x000000ff, true); head.setUint32(104, 0xff000000, true);
  }
  head.setUint32(108, 0x1000 | (mipmaps ? 0x400008 : 0), true);
  return new Blob([head.buffer as ArrayBuffer, ...levels.map((l) => l.buffer as ArrayBuffer)], { type: 'image/vnd-ms.dds' });
}
