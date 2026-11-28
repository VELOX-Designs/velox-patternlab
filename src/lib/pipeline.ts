// Derived images: labels, pattern tile, edited texture (preview + full resolution export).
import { useEffect, useRef, useState } from 'react';
import { useStore } from '../store';
import { labelPixels, Labels, LabImage, toLabImage, Img, ensureFeatures } from '../engine/segment';
import { render, PatternSource } from '../engine/recolor';
import { generate, imageRegistryVersion } from '../engine/patterns';
import type { ColorGroup, DocState, PatternParams } from '../engine/types';
import { resizeImg } from './imgio';

const structKey = (groups: ColorGroup[], soft: number, li?: LabImage) =>
  soft + '|' + (li?.featShade ?? 0) + '|' + groups.map((g) => g.id + (g.background ? 'B' : '') + (g.twinOf ? 'T' : '') + ':' + (g.kind === 'pick' ? `p${g.pickLab?.join(',')}t${g.tol}` : g.centroids.map((c) => c.map((v) => v.toFixed(2)).join(',')).join(';'))).join('/');

let labelCache: { li: LabImage | null; key: string; labels: Labels | null } = { li: null, key: '', labels: null };
export function getLabels(li: LabImage, groups: ColorGroup[], soft: number): Labels {
  const key = structKey(groups, soft, li);
  if (labelCache.li === li && labelCache.key === key && labelCache.labels) return labelCache.labels;
  const labels = labelPixels(li, groups, soft);
  labelCache = { li, key, labels };
  return labels;
}

const patCache = new Map<string, { img: Img; src: PatternSource }>();
export function getPattern(P: PatternParams, res: number) {
  const key = JSON.stringify(P) + '@' + res + '#' + (P.style === 'image' ? imageRegistryVersion.v : 0);
  let v = patCache.get(key);
  if (!v) {
    const img = generate(P, res);
    const li = toLabImage(img);
    const hasAlpha = li.alpha.some((a) => a < 250);
    v = { img, src: { w: img.w, h: img.h, lab: li.lab, alpha: hasAlpha ? li.alpha : undefined } };
    if (patCache.size > 12) patCache.delete(patCache.keys().next().value!);
    patCache.set(key, v);
  }
  return v;
}

export function renderEdited(doc: DocState, li: LabImage, src: Img, mask: Uint8Array | null, maskW: number, maskH: number, f: number, patternRes: number): Img {
  const labels = getLabels(li, doc.groups, doc.softEdges);
  const pat = doc.apply.enabled ? getPattern(doc.pattern, patternRes).src : null;
  // pattern res is relative to its nominal size
  const apply = pat ? { ...doc.apply, scale: doc.apply.scale * (doc.pattern.size / patternRes) } : doc.apply;
  const data = render({
    li, src: src.data, labels, groups: doc.groups, pattern: pat, apply, f,
    mask: doc.mask.enabled && mask ? { data: mask, w: maskW, h: maskH, invert: doc.mask.invert } : null,
  });
  return { w: src.w, h: src.h, data };
}

/** live edited proxy image, recomputed off the input event loop (latest wins) */
export function useEditedProxy(): Img | null {
  const doc = useStore((s) => s.doc);
  const proxy = useStore((s) => s.proxy);
  const li = useStore((s) => s.li);
  const mask = useStore((s) => s.mask);
  const [out, setOut] = useState<Img | null>(null);
  const job = useRef(0);
  useEffect(() => {
    if (!proxy || !li) { setOut(null); return; }
    const id = ++job.current;
    const t = setTimeout(() => {
      if (id !== job.current) return;
      const orig = useStore.getState().original!;
      setOut(renderEdited(doc, li, proxy, mask, proxy.w, proxy.h, proxy.w / orig.w, 512));
    }, 0);
    return () => clearTimeout(t);
  }, [doc.groups, doc.apply, doc.pattern, doc.mask, doc.softEdges, proxy, li, mask]);
  return out;
}

export function usePatternPreview(res = 640): Img {
  const P = useStore((s) => s.doc.pattern);
  const [img, setImg] = useState<Img>(() => getPattern(P, res).img);
  useEffect(() => {
    const t = setTimeout(() => setImg(getPattern(P, res).img), 16);
    return () => clearTimeout(t);
  }, [P, res]);
  return img;
}

/** Full resolution render for export. scale relative to original. */
export async function renderFull(scale: number, customW?: number, customH?: number): Promise<Img> {
  const s = useStore.getState();
  if (!s.original) throw new Error('Kein Bild geladen');
  let base = s.original;
  const w = customW ?? Math.round(base.w * scale), h = customH ?? Math.round(base.h * scale);
  if (w !== base.w || h !== base.h) base = resizeImg(base, w, h);
  await new Promise((r) => setTimeout(r, 30));
  const li = toLabImage(base);
  ensureFeatures(li, s.doc.shade ?? 0);
  const pr = s.proxy!;
  // pattern resolution follows output so tiles stay crisp
  const patRes = Math.min(4096, Math.max(256, Math.round(s.doc.pattern.size * (w / s.original.w))));
  const doc = s.doc;
  const labels = labelPixels(li, doc.groups, doc.softEdges);
  const pat = doc.apply.enabled ? getPattern(doc.pattern, patRes).src : null;
  const apply = pat ? { ...doc.apply, scale: doc.apply.scale * (doc.pattern.size / patRes) } : doc.apply;
  const data = render({
    li, src: base.data, labels, groups: doc.groups, pattern: pat, apply, f: w / s.original.w, opacity: doc.opacity,
    mask: doc.mask.enabled && s.mask ? { data: s.mask, w: pr.w, h: pr.h, invert: doc.mask.invert } : null,
  });
  return { w, h, data };
}
