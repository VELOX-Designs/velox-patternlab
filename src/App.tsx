import { useEffect, useState } from 'react';
import { LayoutDashboard, Paintbrush, Wand2, LayoutTemplate, Palette, FolderOpen, Download, Undo2, Redo2, ImageUp, Save, FileUp, Loader2, RefreshCw, CheckCircle2, ArrowDownCircle, Settings2, FilePlus2 } from 'lucide-react';
import { useStore, Page } from './store';
import { Logo } from './components/Logo';
import { IconBtn, cx, Btn, Empty } from './components/ui';
import Viewport from './components/Viewport';
import ColorPanel from './panels/ColorPanel';
import GeneratorPanel from './panels/GeneratorPanel';
import ExportPanel from './panels/ExportPanel';
import Dashboard from './pages/Dashboard';
import { TemplatesGrid, TemplatePanel } from './pages/Templates';
import { PalettesGrid, PalettePanel } from './pages/Palettes';
import Projects, { exportProjectFile } from './pages/Projects';
import { importTexture, openProjectFile } from './lib/actions';
import { saveProject, startAutosave, restoreAutosave } from './lib/persist';
import type { UpdateState } from './lib/bridge';
import TabBar from './components/TabBar';
import { newTab } from './lib/tabs';

const NAV: { id: Page; label: string; icon: React.ReactNode }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard size={18} /> },
  { id: 'texture', label: 'Texture Editor', icon: <Paintbrush size={18} /> },
  { id: 'generator', label: 'Pattern Generator', icon: <Wand2 size={18} /> },
  { id: 'templates', label: 'Templates', icon: <LayoutTemplate size={18} /> },
  { id: 'palettes', label: 'Color Palettes', icon: <Palette size={18} /> },
  { id: 'projects', label: 'My Projects', icon: <FolderOpen size={18} /> },
  { id: 'export', label: 'Export', icon: <Download size={18} /> },
];

function Sidebar() {
  const page = useStore((s) => s.page);
  const setPage = useStore((s) => s.setPage);
  return (
    <nav className="w-[208px] shrink-0 bg-ink-900 border-r border-ink-750 flex flex-col py-3">
      {NAV.map((n) => (
        <button key={n.id} onClick={() => setPage(n.id)}
          className={cx('mx-2 h-10 px-3 rounded-lg flex items-center gap-3 text-[13px] transition-colors relative',
            page === n.id ? 'bg-ink-800 text-ink-100' : 'text-ink-400 hover:text-ink-100 hover:bg-ink-850')}>
          {page === n.id && <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-full bg-accent" />}
          <span className={page === n.id ? 'text-accent' : ''}>{n.icon}</span>{n.label}
        </button>
      ))}
      <div className="flex-1" />
      <AccentPicker />
    </nav>
  );
}

function AccentPicker() {
  const accent = useStore((s) => s.accent);
  const setAccent = useStore((s) => s.setAccent);
  const presets = ['#3ddc84', '#9bd14b', '#2fd3c4', '#4f8cff', '#ff9a45', '#e85d75', '#c7a46b'];
  return (
    <div className="mx-4 mb-2">
      <div className="text-[10.5px] uppercase tracking-wider text-ink-500 mb-2 flex items-center gap-1"><Settings2 size={11} />Akzentfarbe</div>
      <div className="flex gap-1.5 flex-wrap items-center">
        {presets.map((c) => <button key={c} onClick={() => setAccent(c)} className={cx('w-5 h-5 rounded-full border-2', accent === c ? 'border-white' : 'border-transparent')} style={{ background: c }} />)}
        <input type="color" value={accent} onChange={(e) => setAccent(e.target.value)} className="w-5 h-5" title="Eigene Akzentfarbe" />
      </div>
    </div>
  );
}

function Topbar() {
  const st = useStore();
  const [name, setName] = useState(st.doc.name);
  useEffect(() => setName(st.doc.name), [st.doc.name]);
  return (
    <header className="h-12 shrink-0 bg-ink-900 border-b border-ink-750 flex items-center px-3 gap-2 drag-region">
      <div className="flex items-center gap-2.5 w-[196px]">
        <Logo size={26} />
        <div className="leading-tight">
          <div className="text-[13px] font-bold tracking-wide">VELOX <span className="text-accent">PatternLab</span></div>
          <div className="text-[10px] text-ink-500 -mt-0.5">Texture & Color Studio</div>
        </div>
      </div>
      <div className="flex items-center gap-0.5 no-drag">
        <IconBtn title="Neuer Tab" onClick={async () => { await newTab(); st.setPage('dashboard'); }}><FilePlus2 size={16} /></IconBtn>
        <IconBtn title="Bild importieren (Strg+I)" onClick={() => importTexture()}><ImageUp size={16} /></IconBtn>
        <IconBtn title="Projektdatei öffnen (Strg+O)" onClick={() => openProjectFile()}><FileUp size={16} /></IconBtn>
        <IconBtn title="Projekt speichern (Strg+S)" onClick={() => saveProject()}><Save size={16} /></IconBtn>
        <div className="w-px h-5 bg-ink-700 mx-1.5" />
        <IconBtn title="Rückgängig (Strg+Z)" disabled={!st.past.length} onClick={st.undo}><Undo2 size={16} /></IconBtn>
        <IconBtn title="Wiederholen (Strg+Y)" disabled={!st.future.length} onClick={st.redo}><Redo2 size={16} /></IconBtn>
      </div>
      <div className="flex-1 flex justify-center no-drag">
        <input value={name} onChange={(e) => setName(e.target.value)} onBlur={() => st.update({ name: name || 'Unbenanntes Projekt' }, false)} onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
          className="bg-transparent hover:bg-ink-800 focus:bg-ink-800 text-center rounded-md h-8 px-3 w-80 outline-none text-[13px] text-ink-200 focus:text-ink-100 border border-transparent focus:border-ink-600" />
      </div>
      <div className="flex items-center gap-2 no-drag pr-[140px]">
        <Btn variant="primary" onClick={() => st.setPage('export')}><Download size={14} />Export</Btn>
      </div>
    </header>
  );
}

function UpdateButton() {
  const [u, setU] = useState<UpdateState>({ state: 'idle' });
  const [ver, setVer] = useState('');
  useEffect(() => {
    const v = window.velox;
    if (!v) { setVer('Web'); return; }
    v.version().then(setVer);
    v.onUpdate(setU);
  }, []);
  const v = window.velox;
  if (!v) return <span className="text-ink-500">Web-Vorschau</span>;
  const label = {
    idle: 'Nach Updates suchen', checking: 'Suche Updates …', none: 'Aktuell', available: `Update ${u.version} gefunden`,
    progress: `Lade Update … ${Math.round(u.percent ?? 0)}%`, ready: `Update ${u.version} installieren`, error: 'Update-Prüfung fehlgeschlagen', dev: 'Entwicklungsversion',
  }[u.state] ?? u.state;
  const icon = u.state === 'checking' || u.state === 'progress' ? <Loader2 size={12} className="animate-spin" /> : u.state === 'ready' ? <ArrowDownCircle size={12} /> : u.state === 'none' ? <CheckCircle2 size={12} /> : <RefreshCw size={12} />;
  return (
    <span className="flex items-center gap-2">
      <span className="text-ink-500">v{ver}</span>
      <button title={u.message ?? ''} onClick={() => (u.state === 'ready' ? v.installUpdate() : v.checkUpdate())}
        className={cx('flex items-center gap-1.5 h-5 px-2 rounded-full', u.state === 'ready' ? 'bg-accent text-ink-950 pulse font-semibold' : 'text-ink-400 hover:text-ink-100 hover:bg-ink-800')}>
        {icon}{label}
      </button>
    </span>
  );
}

function Statusbar() {
  const st = useStore();
  const [saved, setSaved] = useState<string>('');
  useEffect(() => {
    const h = () => setSaved(new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    window.addEventListener('vpl-autosaved', h);
    return () => window.removeEventListener('vpl-autosaved', h);
  }, []);
  return (
    <footer className="h-7 shrink-0 bg-ink-900 border-t border-ink-750 flex items-center px-3 gap-4 text-[11px] text-ink-400">
      {st.busy ? <span className="flex items-center gap-1.5 text-accent"><Loader2 size={12} className="animate-spin" />{st.busy}</span> : <span>Bereit</span>}
      {st.original && <span>{st.original.w}×{st.original.h}px · {st.doc.groups.length} Farbgruppen</span>}
      <span>Pattern: {st.doc.pattern.style} · Seed {st.doc.pattern.seed}</span>
      {saved && <span>Autosave {saved}</span>}
      <div className="flex-1" />
      <UpdateButton />
    </footer>
  );
}

function RightPanel() {
  const page = useStore((s) => s.page);
  const title: Record<string, string> = { texture: 'Color Editor', generator: 'Pattern Generator', templates: 'Vorlage', palettes: 'Palette bearbeiten', export: 'Export' };
  if (!title[page]) return null;
  return (
    <aside className="w-[340px] shrink-0 bg-ink-900 border-l border-ink-750 flex flex-col min-h-0">
      <div className="h-10 shrink-0 px-4 flex items-center border-b border-ink-750 text-[12.5px] font-semibold">{title[page]}</div>
      <div className="flex-1 overflow-y-auto">
        {page === 'texture' && <ColorPanel />}
        {page === 'generator' && <GeneratorPanel />}
        {page === 'templates' && <TemplatePanel />}
        {page === 'palettes' && <PalettePanel />}
        {page === 'export' && <ExportPanel />}
      </div>
    </aside>
  );
}

function MainTabs() {
  const page = useStore((s) => s.page);
  const tabs = useStore((s) => s.tabs);
  if (!(page === 'texture' || page === 'export' || (tabs.length > 1 && page === 'generator'))) return null;
  return <TabBar />;
}

function Center() {
  const page = useStore((s) => s.page);
  const original = useStore((s) => s.original);
  const mode = useStore((s) => s.view.mode);
  if (page === 'dashboard') return <Dashboard />;
  if (page === 'templates') return <TemplatesGrid />;
  if (page === 'palettes') return <PalettesGrid />;
  if (page === 'projects') return <Projects />;
  if (page === 'generator') return <Viewport source="pattern" />;
  if (page === 'export') return original && mode !== 'pattern' ? <Viewport source="texture" /> : <Viewport source="pattern" />;
  if (!original) return (
    <Empty icon={<ImageUp size={24} />} title="Textur importieren" text="PNG, JPG oder WEBP hierher ziehen oder auswählen. UV-Maps mit vielen Teilen werden komplett unterstützt.">
      <Btn variant="primary" onClick={() => importTexture()}><ImageUp size={14} />Bild auswählen</Btn>
    </Empty>
  );
  return <Viewport source="texture" />;
}

export default function App() {
  const accent = useStore((s) => s.accent);
  const toast = useStore((s) => s.toast);
  const [drag, setDrag] = useState(false);
  useEffect(() => { document.documentElement.style.setProperty('--accent', accent); }, [accent]);
  useEffect(() => {
    restoreAutosave().catch(() => { }).finally(() => startAutosave());
    window.velox?.onOpenPath?.((f) => openProjectFile(new File([f.data], f.name)));
  }, []);
  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      const st = useStore.getState();
      const inInput = (e.target as HTMLElement).matches('input,textarea,select');
      const k = e.key.toLowerCase();
      if (e.ctrlKey || e.metaKey) {
        if (k === 'z' && !e.shiftKey) { if (!inInput) { e.preventDefault(); st.undo(); } }
        else if (k === 'y' || (k === 'z' && e.shiftKey)) { if (!inInput) { e.preventDefault(); st.redo(); } }
        else if (k === 's') { e.preventDefault(); if (e.shiftKey) exportProjectFile(); else saveProject(); }
        else if (k === 'o') { e.preventDefault(); openProjectFile(); }
        else if (k === 'i') { e.preventDefault(); importTexture(); }
        else if (k === 'e') { e.preventDefault(); st.setPage('export'); }
        return;
      }
      if (inInput) return;
      const tools: Record<string, typeof st.tool> = { h: 'pan', v: 'pan', i: 'pipette', b: 'brush', e: 'erase', c: 'crop', w: 'island', r: 'rect', p: 'place' };
      if (tools[k] && st.page === 'texture') st.set({ tool: tools[k], cropRect: null });
      else if (k === 't') st.setView({ tile: !st.view.tile });
      else if (k === 'g') st.setView({ grid: !st.view.grid });
      else if (k === 'f') st.setView({ fit: st.view.fit + 1 });
      else if (k === '[') st.set({ brushSize: Math.max(2, Math.round(st.brushSize / 1.2)) });
      else if (k === ']') st.set({ brushSize: Math.min(400, Math.round(st.brushSize * 1.2)) });
      else if (k === '\\' && !e.repeat) st.update({ showOriginal: true }, false);
      else if (k === 'escape') st.set({ tool: 'pan', cropRect: null });
    };
    const ku = (e: KeyboardEvent) => { if (e.key === '\\') useStore.getState().update({ showOriginal: false }, false); };
    window.addEventListener('keydown', kd); window.addEventListener('keyup', ku);
    return () => { window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); };
  }, []);
  return (
    <div className="h-full flex flex-col"
      onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={(e) => { if (e.currentTarget === e.target) setDrag(false); }}
      onDrop={(e) => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files[0]; if (f) importTexture(f); }}>
      <Topbar />
      <div className="flex flex-1 min-h-0">
        <Sidebar />
        <main className="flex-1 min-w-0 flex flex-col bg-ink-950">
          <MainTabs />
          <div className="flex-1 min-h-0 relative"><Center /></div>
        </main>
        <RightPanel />
      </div>
      <Statusbar />
      {toast && <div className="fixed bottom-12 left-1/2 -translate-x-1/2 bg-ink-800 border border-ink-600 rounded-lg px-4 py-2 shadow-2xl text-[12.5px] fadein z-50">{toast}</div>}
      {drag && <div className="fixed inset-0 z-40 bg-ink-950/80 border-4 border-dashed border-accent rounded-xl m-3 flex items-center justify-center text-[18px] font-semibold pointer-events-none">Bild oder .vxpat hier ablegen</div>}
    </div>
  );
}
