// Autosave, project library (IndexedDB) and .vxpat project files.
import { useStore, defaultDoc } from '../store';
import type { DocState } from '../engine/types';
import { kvGet, kvSet, projAll, projDel, projGet, projSet } from './db';
import { blobToDataUrl, dataUrlToBlob, fileToImg, imgToBlob, thumbDataUrl } from './imgio';
import { generate } from '../engine/patterns';
import type { Img } from '../engine/segment';
import { uid } from '../engine/color';

export interface ProjectRec {
  id: string; name: string; updated: number; thumb: string;
  doc: DocState; original: Blob | null; pristine: Blob | null;
  mask: Uint8Array | null; maskW: number; maskH: number;
  source?: { name: string; format: string } | null;
}

async function snapshot(): Promise<Omit<ProjectRec, 'id' | 'updated'>> {
  const s = useStore.getState();
  const thumbSrc: Img = s.proxy ?? generate(s.doc.pattern, 220);
  return {
    name: s.doc.name, thumb: thumbDataUrl(thumbSrc), doc: s.doc,
    original: s.original ? await imgToBlob(s.original, 'png') : null,
    pristine: s.pristine && s.pristine !== s.original ? await imgToBlob(s.pristine, 'png') : null,
    mask: s.mask, maskW: s.proxy?.w ?? 0, maskH: s.proxy?.h ?? 0, source: s.source,
  };
}

async function restore(rec: Omit<ProjectRec, 'id' | 'updated'>, id: string | null) {
  const st = useStore.getState();
  const doc = { ...defaultDoc(), ...rec.doc, pattern: { ...defaultDoc().pattern, ...rec.doc.pattern } };
  if (rec.original) {
    const img = await fileToImg(rec.original);
    st.loadImage(img, doc.name, doc);
    if (rec.pristine) useStore.setState({ pristine: await fileToImg(rec.pristine) });
    const s2 = useStore.getState();
    if (rec.mask && s2.proxy && rec.maskW === s2.proxy.w && rec.maskH === s2.proxy.h) useStore.setState({ mask: rec.mask });
  } else {
    st.newProject();
    useStore.setState({ doc });
  }
  useStore.setState({ projectId: id, past: [], future: [], source: rec.source ?? null });
}

// ---------------------------------------------------------------- autosave
let timer: number | undefined;
let lastSaved = -1;
export function startAutosave() {
  useStore.subscribe((s, p) => {
    if (s.dirty === p.dirty) return;
    clearTimeout(timer);
    timer = window.setTimeout(async () => {
      const st = useStore.getState();
      if (st.dirty === lastSaved) return;
      lastSaved = st.dirty;
      try {
        await kvSet('autosave', { ...(await snapshot()), projectId: st.projectId });
        if (st.projectId) await saveProject(false);
        useStore.setState({ toast: useStore.getState().toast });
        window.dispatchEvent(new CustomEvent('vpl-autosaved'));
      } catch (e) { console.warn('autosave', e); }
    }, 1500);
  });
}

export async function restoreAutosave(): Promise<boolean> {
  const rec = await kvGet<ProjectRec & { projectId: string | null }>('autosave');
  if (!rec) return false;
  await restore(rec, rec.projectId ?? null);
  return true;
}

// ---------------------------------------------------------------- projects
export async function saveProject(notify = true, asNew = false): Promise<string> {
  const st = useStore.getState();
  const id = !asNew && st.projectId ? st.projectId : uid();
  const snap = await snapshot();
  await projSet(id, { ...snap, id, updated: Date.now() });
  useStore.setState({ projectId: id });
  if (notify) st.notify('Projekt gespeichert');
  return id;
}
export const listProjects = async () => (await projAll<ProjectRec>()).sort((a, b) => b.updated - a.updated);
export async function openProject(id: string) {
  const rec = await projGet<ProjectRec>(id);
  if (rec) await restore(rec, id);
}
export async function deleteProject(id: string) {
  await projDel(id);
  if (useStore.getState().projectId === id) useStore.setState({ projectId: null });
}
export async function renameProject(id: string, name: string) {
  const rec = await projGet<ProjectRec>(id);
  if (!rec) return;
  rec.name = name; rec.doc = { ...rec.doc, name }; rec.updated = Date.now();
  await projSet(id, rec);
  const st = useStore.getState();
  if (st.projectId === id) st.update({ name }, false);
}
export async function duplicateProject(id: string) {
  const rec = await projGet<ProjectRec>(id);
  if (!rec) return;
  const nid = uid();
  await projSet(nid, { ...rec, id: nid, name: rec.name + ' (Kopie)', doc: { ...rec.doc, name: rec.name + ' (Kopie)' }, updated: Date.now() });
}

// ---------------------------------------------------------------- .vxpat files
export async function projectToFile(): Promise<Blob> {
  const snap = await snapshot();
  const json = {
    format: 'velox-patternlab', version: 1, name: snap.name, doc: snap.doc,
    original: snap.original ? await blobToDataUrl(snap.original) : null,
    pristine: snap.pristine ? await blobToDataUrl(snap.pristine) : null,
    source: snap.source ?? null,
    mask: snap.mask ? { w: snap.maskW, h: snap.maskH, data: toB64(rle(snap.mask)) } : null,
    templates: useStore.getState().userTemplates, palettes: useStore.getState().userPalettes,
  };
  return new Blob([JSON.stringify(json)], { type: 'application/json' });
}

export async function projectFromFile(f: Blob) {
  const j = JSON.parse(await f.text());
  if (j.format !== 'velox-patternlab') throw new Error('Keine PatternLab-Projektdatei');
  const st = useStore.getState();
  // merge user templates / palettes that are not known yet
  const tIds = new Set(st.userTemplates.map((t) => t.id));
  const pIds = new Set(st.userPalettes.map((p) => p.id));
  if (j.templates) st.saveUserTemplates([...st.userTemplates, ...j.templates.filter((t: { id: string }) => !tIds.has(t.id))]);
  if (j.palettes) st.saveUserPalettes([...st.userPalettes, ...j.palettes.filter((p: { id: string }) => !pIds.has(p.id))]);
  let mask: Uint8Array | null = null;
  if (j.mask) mask = unrle(Uint8Array.from(atob(j.mask.data), (c) => c.charCodeAt(0)), j.mask.w * j.mask.h);
  await restore({
    name: j.name, thumb: '', doc: j.doc,
    original: j.original ? await dataUrlToBlob(j.original) : null,
    pristine: j.pristine ? await dataUrlToBlob(j.pristine) : null,
    mask, maskW: j.mask?.w ?? 0, maskH: j.mask?.h ?? 0, source: j.source ?? null,
  }, null);
}

function rle(a: Uint8Array): Uint8Array {
  const out: number[] = [];
  for (let i = 0; i < a.length;) {
    const v = a[i]; let n = 1;
    while (i + n < a.length && a[i + n] === v && n < 255) n++;
    out.push(n, v); i += n;
  }
  return new Uint8Array(out);
}
function unrle(a: Uint8Array, len: number): Uint8Array {
  const out = new Uint8Array(len);
  let p = 0;
  for (let i = 0; i < a.length; i += 2) { out.fill(a[i + 1], p, p + a[i]); p += a[i]; }
  return out;
}

function toB64(a: Uint8Array): string {
  let s = '';
  for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode(...a.subarray(i, i + 0x8000));
  return btoa(s);
}
