import { useStore } from '../store';
import { fileToImg, crop, rotate90, flip } from './imgio';
import { openFile } from './bridge';
import { extractPalette, labelPixels, NONE } from '../engine/segment';
import { luma } from '../engine/color';
import { projectFromFile } from './persist';
import type { Template } from '../engine/types';
import { uid } from '../engine/color';

const IMG_EXT = ['png', 'jpg', 'jpeg', 'webp', 'bmp'];

export async function importTexture(file?: File | null) {
  const st = useStore.getState();
  const f = file ?? (await openFile(IMG_EXT, 'Bilder'));
  if (!f) return;
  if (f.name.toLowerCase().endsWith('.vxpat')) return openProjectFile(f);
  st.set({ busy: 'Bild wird analysiert …' });
  await new Promise((r) => setTimeout(r, 30));
  try {
    const img = await fileToImg(f);
    if (img.w * img.h > 8192 * 8192) throw new Error('Bild ist zu groß (max. 8192×8192)');
    st.loadImage(img, st.original ? st.doc.name : f.name.replace(/\.[^.]+$/, ''));
    useStore.setState({ page: 'texture', projectId: st.original ? st.projectId : null });
    st.notify(`${f.name} geladen – ${useStore.getState().doc.groups.length} Farbgruppen erkannt`);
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
  const img = await fileToImg(f);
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
  const targets = groups.filter((g) => g.enabled && (!onlySelected || st.selected.includes(g.id)));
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
