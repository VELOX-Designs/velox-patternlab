import { create } from 'zustand';
import type { ColorGroup, DocState, Palette, Template, PatternParams } from './engine/types';
import { defaultParams } from './engine/patterns';
import { detectGroups, finalize, LabImage, toLabImage, Img, ensureFeatures } from './engine/segment';
import { fitSize, resizeImg } from './lib/imgio';
import { uid } from './engine/color';

export type Page = 'dashboard' | 'texture' | 'generator' | 'templates' | 'palettes' | 'projects' | 'export';
export type ViewMode = 'edited' | 'original' | 'split' | 'beforeafter' | 'pattern';
export type Tool = 'pan' | 'pipette' | 'brush' | 'erase' | 'crop' | 'island' | 'rect' | 'place';

export const PROXY_MAX = 1600;

interface Snapshot { doc: DocState; original: Img | null; mask: Uint8Array | null }

export interface Version { id: string; name: string; time: number; thumb: string; doc: DocState; original: Img; mask: Uint8Array | null; auto?: boolean }
export interface Tab { id: string; name: string }

export function defaultDoc(): DocState {
  return {
    name: 'Unbenanntes Projekt',
    groups: [], groupCount: 8, detail: true, softEdges: 6, shade: 0.6,
    pattern: defaultParams(),
    apply: { enabled: false, intensity: 1, scale: 1, offsetX: 0.5, offsetY: 0.5, rotation: 0, shading: 1, groups: [], tile: true },
    mask: { enabled: false, invert: false },
    opacity: 1, showOriginal: false, rotation: 0,
  };
}

const LS = (k: string, d: unknown) => { try { const v = localStorage.getItem('vpl.' + k); return v ? JSON.parse(v) : d; } catch { return d; } };
const LSset = (k: string, v: unknown) => localStorage.setItem('vpl.' + k, JSON.stringify(v));

export interface S {
  page: Page;
  doc: DocState;
  original: Img | null;
  pristine: Img | null;
  proxy: Img | null;
  li: LabImage | null;
  mask: Uint8Array | null;
  past: Snapshot[]; future: Snapshot[]; lastCommit: number;
  view: { mode: ViewMode; tile: boolean; grid: boolean; split: number; fit: number };
  tool: Tool; tolerance: number; brushSize: number;
  selected: string[];
  userTemplates: Template[]; userPalettes: Palette[]; accent: string;
  projectId: string | null;
  busy: string | null; toast: string | null;
  cropRect: { x: number; y: number; w: number; h: number } | null;
  dirty: number;
  selectedTemplate: string | null;
  source: { name: string; format: string } | null;
  solo: string | null;
  islandR: number;
  tabs: Tab[]; activeTab: string;
  versions: Version[];
  selectedPalette: string | null;

  setPage: (p: Page) => void;
  update: (patch: Partial<DocState>, hist?: boolean) => void;
  setPattern: (patch: Partial<PatternParams>, hist?: boolean) => void;
  updateGroup: (id: string, patch: Partial<ColorGroup>, hist?: boolean) => void;
  setGroups: (g: ColorGroup[], hist?: boolean) => void;
  loadImage: (img: Img, name?: string, keepDoc?: DocState) => void;
  setOriginal: (img: Img, resetMask?: boolean) => void;
  analyze: (k?: number) => void;
  undo: () => void; redo: () => void;
  setView: (v: Partial<S['view']>) => void;
  set: (p: Partial<S>) => void;
  notify: (t: string) => void;
  saveUserTemplates: (t: Template[]) => void;
  saveUserPalettes: (p: Palette[]) => void;
  setAccent: (c: string) => void;
  commit: () => void;
  newProject: () => void;
}

function buildProxy(img: Img, shade?: number) {
  const [w, h] = fitSize(img.w, img.h, PROXY_MAX);
  const proxy = resizeImg(img, w, h);
  const li = toLabImage(proxy);
  ensureFeatures(li, shade ?? useStore.getState().doc.shade ?? 0.6);
  return { proxy, li };
}

let toastTimer: number | undefined;

export const useStore = create<S>((set, get) => ({
  page: 'dashboard',
  doc: defaultDoc(),
  original: null, pristine: null, proxy: null, li: null, mask: null,
  past: [], future: [], lastCommit: 0,
  view: { mode: 'edited', tile: false, grid: false, split: 0.5, fit: 0 },
  tool: 'pan', tolerance: 15, brushSize: 40,
  selected: [],
  userTemplates: LS('templates', []), userPalettes: LS('palettes', []), accent: LS('accent', '#3ddc84'),
  projectId: null, busy: null, toast: null, cropRect: null, dirty: 0, selectedTemplate: null, selectedPalette: null, source: null, solo: null, islandR: 3, versions: [],
  ...(() => { const id = uid(); return { tabs: [{ id, name: 'Unbenanntes Projekt' }], activeTab: id }; })(),

  setPage: (page) => set({ page }),
  commit: () => {
    const s = get();
    set({ past: [...s.past.slice(-49), { doc: s.doc, original: s.original, mask: s.mask }], future: [], lastCommit: Date.now() });
  },
  update: (patch, hist = true) => {
    const s = get();
    if (hist && Date.now() - s.lastCommit > 450) s.commit();
    else if (hist) set({ lastCommit: Date.now() });
    set({ doc: { ...get().doc, ...patch }, dirty: s.dirty + 1 });
  },
  setPattern: (patch, hist = true) => get().update({ pattern: { ...get().doc.pattern, ...patch } }, hist),
  updateGroup: (id, patch, hist = true) =>
    get().update({ groups: get().doc.groups.map((g) => (g.id === id ? { ...g, ...patch } : g)) }, hist),
  setGroups: (groups, hist = true) => {
    if (hist) get().commit();
    set({ doc: { ...get().doc, groups }, dirty: get().dirty + 1 });
  },
  loadImage: (img, name, keepDoc) => {
    const { proxy, li } = buildProxy(img);
    const base = keepDoc ?? { ...get().doc, name: name ?? get().doc.name };
    if (keepDoc) ensureFeatures(li, keepDoc.shade ?? 0);
    const doc = { ...base, groups: keepDoc ? finalize(li, keepDoc.groups) : detectGroups(li, base.groupCount, 7, base.detail, base.shade ?? 0.6) };
    const versions = keepDoc ? get().versions : [{ id: uid(), name: 'Original', time: Date.now(), thumb: '', doc, original: img, mask: null, auto: true }];
    set({ original: img, pristine: img, proxy, li, doc, mask: null, past: [], future: [], selected: [], versions, view: { ...get().view, mode: 'edited', fit: get().view.fit + 1 }, dirty: get().dirty + 1 });
  },
  setOriginal: (img, resetMask = true) => {
    get().commit();
    const { proxy, li } = buildProxy(img);
    set({ original: img, proxy, li, mask: resetMask ? null : get().mask, doc: { ...get().doc, groups: finalize(li, get().doc.groups) }, view: { ...get().view, fit: get().view.fit + 1 }, dirty: get().dirty + 1 });
  },
  analyze: (k) => {
    const s = get();
    if (!s.li) return;
    s.commit();
    const groupCount = k ?? s.doc.groupCount;
    set({ doc: { ...s.doc, groupCount, groups: detectGroups(s.li, groupCount, 7, s.doc.detail, s.doc.shade) }, selected: [], dirty: s.dirty + 1 });
  },
  undo: () => {
    const s = get();
    const prev = s.past[s.past.length - 1];
    if (!prev) return;
    const cur: Snapshot = { doc: s.doc, original: s.original, mask: s.mask };
    const patch: Partial<S> = { doc: prev.doc, mask: prev.mask, past: s.past.slice(0, -1), future: [cur, ...s.future], lastCommit: 0, dirty: s.dirty + 1 };
    if (prev.original !== s.original && prev.original) Object.assign(patch, { original: prev.original }, buildProxy(prev.original));
    set(patch);
  },
  redo: () => {
    const s = get();
    const next = s.future[0];
    if (!next) return;
    const cur: Snapshot = { doc: s.doc, original: s.original, mask: s.mask };
    const patch: Partial<S> = { doc: next.doc, mask: next.mask, future: s.future.slice(1), past: [...s.past, cur], lastCommit: 0, dirty: s.dirty + 1 };
    if (next.original !== s.original && next.original) Object.assign(patch, { original: next.original }, buildProxy(next.original));
    set(patch);
  },
  setView: (v) => set({ view: { ...get().view, ...v } }),
  set: (p) => set(p),
  notify: (t) => {
    set({ toast: t });
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => set({ toast: null }), 2600);
  },
  saveUserTemplates: (t) => { LSset('templates', t); set({ userTemplates: t }); },
  saveUserPalettes: (p) => { LSset('palettes', p); set({ userPalettes: p }); },
  setAccent: (c) => { LSset('accent', c); set({ accent: c }); },
  newProject: () => set({ doc: defaultDoc(), original: null, pristine: null, proxy: null, li: null, mask: null, past: [], future: [], projectId: null, selected: [], versions: [], source: null, solo: null, cropRect: null, dirty: get().dirty + 1 }),
}));

export const newId = uid;
