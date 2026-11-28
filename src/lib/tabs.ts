// Several textures open at once. The active tab lives in the store; inactive tabs are kept in
// memory (fast switching) and in IndexedDB ('tab:<id>') so they survive a restart.
import { useStore, S, Version } from '../store';
import { uid } from '../engine/color';
import { kvDel } from './db';
import { saveTabNow, loadTab } from './persist';
import { renderEdited } from './pipeline';
import { resizeImg, fitSize, imgToCanvas } from './imgio';

const FIELDS = ['doc', 'original', 'pristine', 'proxy', 'li', 'mask', 'past', 'future', 'projectId', 'source', 'selected', 'solo', 'cropRect', 'versions', 'lastCommit'] as const;
type Session = Pick<S, (typeof FIELDS)[number]>;
const cache = new Map<string, Session>();

function stash(): Session {
  const s = useStore.getState();
  const o = {} as Record<string, unknown>;
  for (const k of FIELDS) o[k] = s[k];
  return o as Session;
}

export function tabName(id: string): string {
  const s = useStore.getState();
  if (id === s.activeTab) return s.doc.name;
  return cache.get(id)?.doc.name ?? s.tabs.find((t) => t.id === id)?.name ?? 'Textur';
}

/** remember names of inactive tabs for the tab bar and the tabs index */
function syncNames() {
  const s = useStore.getState();
  useStore.setState({ tabs: s.tabs.map((t) => ({ ...t, name: tabName(t.id) })) });
}

export async function newTab(): Promise<string> {
  const s = useStore.getState();
  cache.set(s.activeTab, stash());
  syncNames();
  saveTabNow(s.activeTab).catch(() => { });
  const id = uid();
  s.newProject();
  useStore.setState({ tabs: [...useStore.getState().tabs, { id, name: 'Unbenanntes Projekt' }], activeTab: id });
  return id;
}

export async function switchTab(id: string) {
  const s = useStore.getState();
  if (id === s.activeTab) return;
  cache.set(s.activeTab, stash());
  syncNames();
  saveTabNow(s.activeTab).catch(() => { });
  const c = cache.get(id);
  if (c) useStore.setState({ ...c, activeTab: id, view: { ...s.view, fit: s.view.fit + 1 }, tool: 'pan', dirty: s.dirty + 1 });
  else {
    useStore.setState({ busy: 'Textur wird geladen …' });
    s.newProject();
    useStore.setState({ activeTab: id });
    await loadTab(id);
    useStore.setState({ busy: null });
  }
  if (s.page === 'dashboard' || s.page === 'projects') useStore.setState({ page: useStore.getState().original ? 'texture' : s.page });
}

export async function closeTab(id: string) {
  const s = useStore.getState();
  if (s.tabs.length <= 1) {
    s.newProject();
    const nid = uid();
    useStore.setState({ tabs: [{ id: nid, name: 'Unbenanntes Projekt' }], activeTab: nid });
  } else {
    if (id === s.activeTab) {
      const i = s.tabs.findIndex((t) => t.id === id);
      await switchTab(s.tabs[i + 1]?.id ?? s.tabs[i - 1].id);
    }
    useStore.setState({ tabs: useStore.getState().tabs.filter((t) => t.id !== id) });
  }
  cache.delete(id);
  kvDel('tab:' + id).catch(() => { });
  useStore.setState({ dirty: useStore.getState().dirty + 1 });
}

/** opening something while the current tab already holds a texture -> new tab */
export async function ensureFreeTab() {
  if (useStore.getState().original) await newTab();
}

// ---------------------------------------------------------------- versions
function thumbOf(): string {
  const s = useStore.getState();
  if (!s.proxy || !s.li || !s.original) return '';
  const ed = renderEdited(s.doc, s.li, s.proxy, s.mask, s.proxy.w, s.proxy.h, s.proxy.w / s.original.w, 256);
  const [w, h] = fitSize(ed.w, ed.h, 120);
  return (imgToCanvas(resizeImg(ed, w, h)) as HTMLCanvasElement).toDataURL('image/webp', 0.8);
}

export function addVersion(name?: string) {
  const s = useStore.getState();
  if (!s.original) return;
  const v: Version = {
    id: uid(), name: name || 'Version ' + (s.versions.filter((x) => !x.auto).length + 1), time: Date.now(),
    thumb: thumbOf(), doc: s.doc, original: s.original, mask: s.mask,
  };
  useStore.setState({ versions: [...s.versions, v], dirty: s.dirty + 1 });
  s.notify(`„${v.name}“ gespeichert`);
}

export function restoreVersion(id: string) {
  const s = useStore.getState();
  const v = s.versions.find((x) => x.id === id);
  if (!v) return;
  s.commit(); // undo-able
  if (v.original !== s.original) s.setOriginal(v.original, false);
  useStore.setState({ doc: v.doc, mask: v.mask, selected: [], solo: null, dirty: useStore.getState().dirty + 1 });
  s.notify(`„${v.name}“ wiederhergestellt – Strg+Z macht es rückgängig`);
}

export function deleteVersion(id: string) {
  const s = useStore.getState();
  useStore.setState({ versions: s.versions.filter((v) => v.id !== id), dirty: s.dirty + 1 });
}
