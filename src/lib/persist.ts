// Autosave (per tab), project library (IndexedDB) and .vxpat project files.
import { useStore, defaultDoc, Version } from '../store';
import type { DocState } from '../engine/types';
import { kvGet, kvSet, projAll, projDel, projGet, projSet } from './db';
import { blobToDataUrl, dataUrlToBlob, fileToImg, imgToBlob, thumbDataUrl } from './imgio';
import { generate } from '../engine/patterns';
import type { Img } from '../engine/segment';
import { uid } from '../engine/color';
import { ensureTemplateImages, getTemplateImageBlob, putTemplateImageBlob } from './tplimages';

/** stored version: original image only when it differs from the project's current/pristine image */
interface VersionRec { id: string; name: string; time: number; thumb: string; doc: DocState; mask: Uint8Array | null; auto?: boolean; img: 'current' | 'pristine' | Blob }

export interface ProjectRec {
  id: string; name: string; updated: number; thumb: string;
  doc: DocState; original: Blob | null; pristine: Blob | null;
  mask: Uint8Array | null; maskW: number; maskH: number;
  source?: { name: string; format: string } | null;
  versions?: VersionRec[];
}

type Snap = Omit<ProjectRec, 'id' | 'updated'>;

async function snapshot(): Promise<Snap> {
  const s = useStore.getState();
  const thumbSrc: Img = s.proxy ?? generate(s.doc.pattern, 220);
  const versions: VersionRec[] = [];
  for (const v of s.versions) {
    versions.push({
      id: v.id, name: v.name, time: v.time, thumb: v.thumb, doc: v.doc, mask: v.mask, auto: v.auto,
      img: v.original === s.original ? 'current' : v.original === s.pristine ? 'pristine' : await imgToBlob(v.original, 'png'),
    });
  }
  return {
    name: s.doc.name, thumb: thumbDataUrl(thumbSrc), doc: s.doc,
    original: s.original ? await imgToBlob(s.original, 'png') : null,
    pristine: s.pristine && s.pristine !== s.original ? await imgToBlob(s.pristine, 'png') : null,
    mask: s.mask, maskW: s.proxy?.w ?? 0, maskH: s.proxy?.h ?? 0, source: s.source, versions,
  };
}

async function restore(rec: Snap, id: string | null) {
  const st = useStore.getState();
  const doc = { ...defaultDoc(), ...rec.doc, pattern: { ...defaultDoc().pattern, ...rec.doc.pattern }, apply: { ...defaultDoc().apply, ...rec.doc.apply } };
  await ensureTemplateImages([doc.pattern.imageId]);
  if (rec.original) {
    const img = await fileToImg(rec.original);
    st.loadImage(img, doc.name, doc);
    if (rec.pristine) useStore.setState({ pristine: await fileToImg(rec.pristine) });
    const s2 = useStore.getState();
    if (rec.mask && s2.proxy && rec.maskW === s2.proxy.w && rec.maskH === s2.proxy.h) useStore.setState({ mask: rec.mask });
    const versions: Version[] = [];
    for (const v of rec.versions ?? []) {
      const s3 = useStore.getState();
      const original = v.img === 'current' ? s3.original! : v.img === 'pristine' ? (s3.pristine ?? s3.original!) : await fileToImg(v.img);
      versions.push({ id: v.id, name: v.name, time: v.time, thumb: v.thumb, doc: { ...doc, ...v.doc }, mask: v.mask, auto: v.auto, original });
    }
    if (!rec.versions) {
      const s3 = useStore.getState();
      versions.push({
        id: uid(), name: 'Original', time: Date.now(), thumb: '', auto: true, mask: null, original: s3.pristine ?? s3.original!,
        doc: { ...doc, apply: { ...doc.apply, enabled: false }, mask: { ...doc.mask, enabled: false }, groups: doc.groups.map((g) => ({ ...g, target: null, brightness: 0, saturation: 0, contrast: 0, hue: 0, enabled: true })) },
      });
    }
    useStore.setState({ versions });
  } else {
    st.newProject();
    useStore.setState({ doc });
  }
  useStore.setState({ projectId: id, past: [], future: [], source: rec.source ?? null });
}

// ---------------------------------------------------------------- autosave (tabs)
let timer: number | undefined;
let lastSaved = -1;

export async function saveTabNow(tabId: string) {
  const s = useStore.getState();
  if (tabId !== s.activeTab) return;
  await kvSet('tab:' + tabId, { ...(await snapshot()), projectId: s.projectId });
  await kvSet('tabs', { list: useStore.getState().tabs, active: useStore.getState().activeTab });
}

export async function loadTab(tabId: string) {
  const rec = await kvGet<ProjectRec & { projectId: string | null }>('tab:' + tabId);
  if (rec) await restore(rec, rec.projectId ?? null);
}

export function startAutosave() {
  useStore.subscribe((s, p) => {
    if (s.dirty === p.dirty && s.tabs === p.tabs) return;
    clearTimeout(timer);
    timer = window.setTimeout(async () => {
      const st = useStore.getState();
      if (st.dirty === lastSaved) { await kvSet('tabs', { list: st.tabs, active: st.activeTab }); return; }
      lastSaved = st.dirty;
      try {
        await saveTabNow(st.activeTab);
        if (st.projectId) await saveProject(false);
        window.dispatchEvent(new CustomEvent('vpl-autosaved'));
      } catch (e) { console.warn('autosave', e); }
    }, 1500);
  });
}

export async function restoreAutosave(): Promise<boolean> {
  const st = useStore.getState();
  await ensureTemplateImages(st.userTemplates.map((t) => t.params.imageId));
  const idx = await kvGet<{ list: { id: string; name: string }[]; active: string }>('tabs');
  if (idx?.list?.length) {
    useStore.setState({ tabs: idx.list, activeTab: idx.active });
    await loadTab(idx.active);
    return true;
  }
  // 1.0/1.1 single autosave -> becomes the first tab
  const rec = await kvGet<ProjectRec & { projectId: string | null }>('autosave');
  if (!rec) return false;
  await restore(rec, rec.projectId ?? null);
  useStore.setState({ tabs: [{ id: st.activeTab, name: rec.name }] });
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
  if (!rec) return;
  const { ensureFreeTab } = await import('./tabs');
  await ensureFreeTab();
  await restore(rec, id);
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
  const st = useStore.getState();
  const imgIds = new Set([st.doc.pattern.imageId, ...st.userTemplates.map((t) => t.params.imageId)].filter(Boolean) as string[]);
  const images: Record<string, string> = {};
  for (const id of imgIds) { const b = await getTemplateImageBlob(id); if (b) images[id] = await blobToDataUrl(b); }
  const versions = [];
  for (const v of snap.versions ?? []) versions.push({ ...v, mask: v.mask ? { data: toB64(rle(v.mask)) } : null, img: typeof v.img === 'string' ? v.img : await blobToDataUrl(v.img) });
  const json = {
    format: 'velox-patternlab', version: 2, name: snap.name, doc: snap.doc,
    original: snap.original ? await blobToDataUrl(snap.original) : null,
    pristine: snap.pristine ? await blobToDataUrl(snap.pristine) : null,
    source: snap.source ?? null,
    mask: snap.mask ? { w: snap.maskW, h: snap.maskH, data: toB64(rle(snap.mask)) } : null,
    versions,
    templates: st.userTemplates, palettes: st.userPalettes, images,
  };
  return new Blob([JSON.stringify(json)], { type: 'application/json' });
}

export async function projectFromFile(f: Blob) {
  const j = JSON.parse(await f.text());
  if (j.format !== 'velox-patternlab') throw new Error('Keine PatternLab-Projektdatei');
  const st = useStore.getState();
  for (const [id, url] of Object.entries((j.images ?? {}) as Record<string, string>)) {
    if (!(await getTemplateImageBlob(id))) await putTemplateImageBlob(id, await dataUrlToBlob(url));
  }
  const tIds = new Set(st.userTemplates.map((t) => t.id));
  const pIds = new Set(st.userPalettes.map((p) => p.id));
  if (j.templates) st.saveUserTemplates([...st.userTemplates, ...j.templates.filter((t: { id: string }) => !tIds.has(t.id))]);
  if (j.palettes) st.saveUserPalettes([...st.userPalettes, ...j.palettes.filter((p: { id: string }) => !pIds.has(p.id))]);
  const len = j.mask ? j.mask.w * j.mask.h : 0;
  const mask = j.mask ? unrle(Uint8Array.from(atob(j.mask.data), (c) => c.charCodeAt(0)), len) : null;
  const versions: VersionRec[] = [];
  for (const v of j.versions ?? []) versions.push({
    ...v, mask: v.mask && len ? unrle(Uint8Array.from(atob(v.mask.data), (c) => c.charCodeAt(0)), len) : null,
    img: v.img === 'current' || v.img === 'pristine' ? v.img : await dataUrlToBlob(v.img),
  });
  const { ensureFreeTab } = await import('./tabs');
  await ensureFreeTab();
  await restore({
    name: j.name, thumb: '', doc: j.doc,
    original: j.original ? await dataUrlToBlob(j.original) : null,
    pristine: j.pristine ? await dataUrlToBlob(j.pristine) : null,
    mask, maskW: j.mask?.w ?? 0, maskH: j.mask?.h ?? 0, source: j.source ?? null, versions,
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
