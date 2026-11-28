import { useStore } from '../store';
import { loadAnyImage, crop, rotate90, flip, resizeImg } from './imgio';
import { openFile } from './bridge';
import { extractPalette, labelPixels, NONE, detectGroups, toLabImage, Img } from '../engine/segment';
import { defaultParams } from '../engine/patterns';
import type { PatternParams } from '../engine/types';
import { luma } from '../engine/color';
import { projectFromFile } from './persist';
import { getLabels } from './pipeline';
import { pickImageFiles, templateFromImageFile } from './tplimages';
import type { Template } from '../engine/types';
import { uid } from '../engine/color';

const IMG_EXT = ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'dds'];

export async function importTexture(file?: File | null, replace = false) {
  const st = useStore.getState();
  const f = file ?? (await openFile(IMG_EXT, 'Bilder'));
  if (!f) return;
  if (f.name.toLowerCase().endsWith('.vxpat')) return openProjectFile(f);
  st.set({ busy: 'Bild wird analysiert …' });
  await new Promise((r) => setTimeout(r, 30));
  try {
    const { img, format } = await loadAnyImage(f);
    if (img.w * img.h > 8192 * 8192) throw new Error('Bild ist zu groß (max. 8192×8192)');
    if (!replace && useStore.getState().original) { const { newTab } = await import('./tabs'); await newTab(); useStore.setState({ busy: 'Bild wird analysiert …' }); }
    const cur = useStore.getState();
    cur.loadImage(img, replace && cur.original ? cur.doc.name : f.name.replace(/\.[^.]+$/, ''));
    useStore.setState({ page: 'texture', projectId: replace ? cur.projectId : null, source: { name: f.name, format } });
    st.notify(`${f.name} (${format}) geladen – ${useStore.getState().doc.groups.length} Farbgruppen erkannt`);
  } catch (e) { st.notify('Fehler: ' + (e as Error).message); }
  finally { useStore.setState({ busy: null }); }
}

export async function openProjectFile(file?: File | null) {
  const st = useStore.getState();
  const f = file ?? (await openFile(['vxpat'], 'PatternLab Projekt'));
  if (!f) return;
  st.set({ busy: 'Projekt wird geöffnet …' });
  try { await projectFromFile(f); st.notify('Projekt geöffnet'); useStore.setState({ page: useStore.getState().original ? 'texture' : 'generator' }); }
  catch (e) { st.notify('Fehler: ' + (e as Error).message); }
  finally { useStore.setState({ busy: null }); }
}

export async function paletteFromImageFile(n = 5): Promise<string[] | null> {
  const f = await openFile(IMG_EXT, 'Bilder');
  if (!f) return null;
  const { img } = await loadAnyImage(f);
  return extractPalette(img, n);
}

export function paletteFromTexture(n = 6): string[] | null {
  const st = useStore.getState();
  if (!st.proxy) return null;
  return extractPalette(st.proxy, n);
}

/** map palette colors onto color groups by brightness order (keeps light/dark structure) */
export function applyPaletteToGroups(colors: string[], onlySelected = false) {
  const st = useStore.getState();
  const groups = st.doc.groups;
  const targets = groups.filter((g) => g.enabled && (onlySelected ? st.selected.includes(g.id) : !g.background));
  if (!targets.length || !colors.length) return;
  const byL = [...targets].sort((a, b) => a.mean[0] - b.mean[0]);
  const pal = [...colors].sort((a, b) => luma(a) - luma(b));
  const map = new Map<string, string>();
  byL.forEach((g, i) => map.set(g.id, pal[Math.round((i / Math.max(1, byL.length - 1)) * (pal.length - 1))]));
  st.setGroups(groups.map((g) => (map.has(g.id) ? { ...g, target: map.get(g.id)! } : g)));
  st.notify('Palette auf Farbgruppen angewendet');
}

export function maskFromSelected() {
  const st = useStore.getState();
  if (!st.li || !st.selected.length) return;
  const lb = labelPixels(st.li, st.doc.groups, 0);
  const idx = new Set(st.selected.map((id) => st.doc.groups.findIndex((g) => g.id === id)));
  const m = new Uint8Array(lb.l1.length);
  for (let i = 0; i < m.length; i++) if (lb.l1[i] !== NONE && idx.has(lb.l1[i])) m[i] = 255;
  st.commit();
  st.set({ mask: m });
  st.update({ mask: { enabled: true, invert: false } }, false);
  st.notify('Maske aus ausgewählten Gruppen erstellt');
}

export function applyCrop() {
  const st = useStore.getState();
  const r = st.cropRect;
  if (!r || !st.original || !st.proxy || r.w < 4 || r.h < 4) return;
  const k = st.original.w / st.proxy.w;
  st.setOriginal(crop(st.original, r.x * k, r.y * k, r.w * k, r.h * k));
  st.set({ cropRect: null, tool: 'pan' });
  st.notify('Zugeschnitten');
}

export function rotateTexture(dir: 1 | -1) {
  const st = useStore.getState();
  if (st.original) st.setOriginal(rotate90(st.original, dir));
}
export function flipTexture(h: boolean) {
  const st = useStore.getState();
  if (st.original) st.setOriginal(flip(st.original, h));
}
export function restorePristine() {
  const st = useStore.getState();
  if (!st.pristine) return;
  st.setOriginal(st.pristine);
  st.analyze();
  st.notify('Original wiederhergestellt');
}

export function saveAsTemplate(name?: string) {
  const st = useStore.getState();
  const t: Template = { id: 'u-' + uid(), name: name || 'Eigene Vorlage ' + (st.userTemplates.length + 1), category: 'Custom', params: { ...st.doc.pattern } };
  st.saveUserTemplates([...st.userTemplates, t]);
  st.notify(`Vorlage „${t.name}“ gespeichert`);
  return t;
}

/**
 * Analyse a camo reference photo: colors ordered by coverage (base first) and blob size,
 * mapped onto spot-camo generator settings.
 */
export function paramsFromReference(src: Img, nColors = 5): PatternParams {
  // analyse a small, averaged copy: fabric grain and noise would otherwise split every blob
  const k = Math.min(1, 160 / Math.max(src.w, src.h));
  const img = resizeImg(src, src.w * k, src.h * k);
  const li = toLabImage(img);
  const groups = detectGroups(li, nColors, 5, false, 0.35).filter((g) => !g.background || true);
  const lb = labelPixels(li, groups, 0);
  // mean horizontal + vertical run length of same label = typical blob size in px
  let runs = 0, len = 0;
  for (let y = 0; y < li.h; y += 3) { let prev = -1; for (let x = 0; x < li.w; x++) { const l = lb.l1[y * li.w + x]; if (l !== prev) { runs++; prev = l; } len++; } }
  for (let x = 0; x < li.w; x += 3) { let prev = -1; for (let y = 0; y < li.h; y++) { const l = lb.l1[y * li.w + x]; if (l !== prev) { runs++; prev = l; } len++; } }
  const blob = len / Math.max(1, runs);
  const blobsAcross = Math.max(img.w, img.h) / Math.max(2, blob);
  // spot style: fine lattice = per*4.5 ≈ blobsAcross/2  ->  per = blobsAcross/9 ; scale = 4/per
  const per = Math.max(1, blobsAcross / 9);
  const scale = Math.max(0.3, Math.min(4, 4 / per));
  const colors = groups.map((g) => g.orig); // finalize sorts by share: base color first
  return defaultParams({ style: 'spots', colors, scale, detail: 0.6, density: 0.55, randomness: 0.5, softness: 0.02, grain: 0.2, seed: Math.floor(Math.random() * 99999) });
}

export async function templateFromReferenceFile(): Promise<PatternParams | null> {
  const f = await openFile(IMG_EXT, 'Bilder');
  if (!f) return null;
  const { img } = await loadAnyImage(f);
  return paramsFromReference(img);
}

/** select / deselect a whole UV island (connected non-background area) into the edit mask */
export function toggleIsland(x: number, y: number, remove: boolean) {
  const st = useStore.getState();
  if (!st.li || !st.proxy) return;
  const W = st.proxy.w, H = st.proxy.h, n = W * H;
  const sx = Math.floor(x), sy = Math.floor(y);
  if (sx < 0 || sy < 0 || sx >= W || sy >= H) return;
  const gb = st.doc.groups.findIndex((g) => g.background);
  if (gb < 0) { st.notify('Kein Hintergrund erkannt – nutze den Pinsel'); return; }
  const lb = getLabels(st.li, st.doc.groups, st.doc.softEdges);
  const part = new Uint8Array(n);
  for (let i = 0; i < n; i++) part[i] = lb.l1[i] !== gb && lb.l1[i] !== NONE ? 1 : 0;
  const start = sy * W + sx;
  if (!part[start]) { st.notify('Das ist Hintergrund – klicke auf ein Teil'); return; }
  // erode so that thin bridges between neighbouring UV parts break apart
  const R = Math.max(1, Math.round(st.islandR * (W / 1600)));
  let core = part;
  for (let r = 0; r < R; r++) {
    const nx = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      if (!core[i]) continue;
      const px = i % W;
      if (px > 0 && px < W - 1 && i >= W && i < n - W && core[i - 1] && core[i + 1] && core[i - W] && core[i + W]) nx[i] = 1;
    }
    core = nx;
  }
  const stack = new Int32Array(n);
  const nbs = (i: number) => { const px = i % W; return [px > 0 ? i - 1 : -1, px < W - 1 ? i + 1 : -1, i >= W ? i - W : -1, i < n - W ? i + W : -1]; };
  // seed: clicked pixel, or nearest core pixel inside the part
  let seed = core[start] ? start : -1;
  if (seed < 0) {
    const seen0 = new Uint8Array(n); let rd = 0, sp0 = 0; stack[sp0++] = start; seen0[start] = 1;
    while (rd < sp0 && seed < 0) { const i = stack[rd++]; if (core[i]) { seed = i; break; } for (const j of nbs(i)) if (j >= 0 && !seen0[j] && part[j]) { seen0[j] = 1; stack[sp0++] = j; } }
  }
  const comp = new Uint8Array(n);
  let count = 0;
  if (seed < 0) { comp[start] = 1; count = 1; }
  else {
    let sp = 0; stack[sp++] = seed; comp[seed] = 1;
    while (sp) { const i = stack[--sp]; count++; for (const j of nbs(i)) if (j >= 0 && !comp[j] && core[j]) { comp[j] = 1; stack[sp++] = j; } }
  }
  // grow back R+1 px inside the part (restores the eroded rim and soft edges)
  let front: number[] = [];
  for (let i = 0; i < n; i++) if (comp[i]) front.push(i);
  for (let r = 0; r <= R; r++) {
    const next: number[] = [];
    for (const i of front) for (const j of nbs(i)) if (j >= 0 && !comp[j] && (part[j] || r === R)) { comp[j] = 1; next.push(j); }
    front = next; count += next.length;
  }
  const m = st.mask ? new Uint8Array(st.mask) : new Uint8Array(n);
  for (let i = 0; i < n; i++) if (comp[i]) m[i] = remove ? 0 : 255;
  st.commit();
  st.set({ mask: m, dirty: st.dirty + 1 });
  if (!st.doc.mask.enabled) st.update({ mask: { ...st.doc.mask, enabled: true } }, false);
  st.notify(remove ? 'Teil aus Auswahl entfernt' : `Teil ausgewählt (${Math.round((count / n) * 1000) / 10}% der Fläche)`);
}

/** add / remove a rectangle (proxy pixel coords) to the edit mask */
export function maskRect(r: { x: number; y: number; w: number; h: number }, remove: boolean) {
  const st = useStore.getState();
  if (!st.proxy || r.w < 1 || r.h < 1) return;
  const W = st.proxy.w, H = st.proxy.h;
  const m = st.mask ? new Uint8Array(st.mask) : new Uint8Array(W * H);
  const x0 = Math.max(0, Math.floor(r.x)), y0 = Math.max(0, Math.floor(r.y));
  const x1 = Math.min(W, Math.ceil(r.x + r.w)), y1 = Math.min(H, Math.ceil(r.y + r.h));
  for (let y = y0; y < y1; y++) m.fill(remove ? 0 : 255, y * W + x0, y * W + x1);
  st.commit();
  st.set({ mask: m, cropRect: null, dirty: st.dirty + 1 });
  if (!st.doc.mask.enabled) st.update({ mask: { ...st.doc.mask, enabled: true } }, false);
}

/** upload one or more images as own templates; the first becomes the current pattern */
export async function uploadPatternImages(multiple = true, files?: File[]) {
  const st = useStore.getState();
  const list = files ?? (await pickImageFiles(multiple));
  if (!list.length) return [];
  st.set({ busy: 'Bilder werden als Vorlage gespeichert …' });
  const made: Template[] = [];
  try {
    for (const f of list) made.push(await templateFromImageFile(f));
    const s2 = useStore.getState();
    s2.saveUserTemplates([...s2.userTemplates, ...made]);
    s2.setPattern({ ...made[0].params });
    s2.set({ selectedTemplate: made[0].id });
    s2.notify(made.length > 1 ? `${made.length} eigene Vorlagen gespeichert` : `Vorlage „${made[0].name}“ gespeichert`);
  } catch (e) { st.notify('Fehler: ' + (e as Error).message); }
  finally { useStore.setState({ busy: null }); }
  return made;
}

/** image straight onto the texture */
export async function imageOntoTexture() {
  const made = await uploadPatternImages(false);
  if (!made.length) return;
  const st = useStore.getState();
  const hasAlpha = !made[0].params.tileable;
  st.update({ apply: { ...st.doc.apply, enabled: true, tile: !hasAlpha, offsetX: 0.5, offsetY: 0.5 } });
  st.setPage('texture');
  st.notify(hasAlpha ? 'Bild als Aufkleber platziert – mit „Platzieren“ verschieben' : 'Bild als Muster auf die Textur gelegt');
}

/** pattern is painted on with the brush: empty mask + brush tool */
export function paintPatternMode() {
  const st = useStore.getState();
  if (!st.proxy) return;
  st.commit();
  st.set({ mask: new Uint8Array(st.proxy.w * st.proxy.h), tool: 'brush', dirty: st.dirty + 1 });
  st.update({ apply: { ...st.doc.apply, enabled: true }, mask: { enabled: true, invert: false } }, false);
  st.notify('Mit dem Pinsel über die Textur malen – das Muster erscheint dort');
}
