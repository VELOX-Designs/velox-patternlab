import { useEffect, useState } from 'react';
import { FolderOpen, Copy, Trash2, Pencil, Plus, FileUp, FileDown, Check } from 'lucide-react';
import { useStore } from '../store';
import { listProjects, openProject, deleteProject, duplicateProject, renameProject, saveProject, ProjectRec, projectToFile } from '../lib/persist';
import { Btn, IconBtn, Empty } from '../components/ui';
import { openProjectFile } from '../lib/actions';
import { saveBlob } from '../lib/bridge';

export function useProjects() {
  const [list, setList] = useState<ProjectRec[]>([]);
  const reload = () => listProjects().then(setList);
  useEffect(() => {
    reload();
    const h = () => reload();
    window.addEventListener('vpl-autosaved', h);
    return () => window.removeEventListener('vpl-autosaved', h);
  }, []);
  return { list, reload };
}

export async function exportProjectFile() {
  const st = useStore.getState();
  const b = await projectToFile();
  const p = await saveBlob(b, (st.doc.name || 'projekt').replace(/[\\/:*?"<>|]/g, '_') + '.vxpat', 'vxpat', 'PatternLab Projekt');
  if (p) st.notify('Projektdatei gespeichert');
}

export default function Projects() {
  const st = useStore();
  const { list, reload } = useProjects();
  const [ren, setRen] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [confirm, setConfirm] = useState<string | null>(null);
  return (
    <div className="h-full overflow-y-auto px-6 py-5">
      <div className="flex items-center gap-2 mb-5">
        <div className="text-[18px] font-semibold flex-1">Meine Projekte</div>
        <Btn onClick={() => openProjectFile()}><FileUp size={14} />Projektdatei öffnen</Btn>
        <Btn onClick={exportProjectFile}><FileDown size={14} />Als Datei speichern</Btn>
        <Btn variant="primary" onClick={async () => { await saveProject(); reload(); }}><Plus size={14} />Aktuelles speichern</Btn>
      </div>
      {!list.length ? <Empty icon={<FolderOpen size={22} />} title="Noch keine Projekte" text="Speichere dein aktuelles Projekt (Strg+S). Projekte enthalten Bilder, Farbgruppen, Pattern, Maske und Einstellungen." /> : (
        <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))' }}>
          {list.map((p) => (
            <div key={p.id} className={'rounded-xl border bg-ink-850 overflow-hidden group ' + (st.projectId === p.id ? 'border-accent' : 'border-ink-750')}>
              <button className="block w-full aspect-[4/3] checker overflow-hidden" onClick={async () => { st.set({ busy: 'Projekt wird geöffnet …' }); await openProject(p.id); st.set({ busy: null, page: useStore.getState().original ? 'texture' : 'generator' }); }}>
                <img src={p.thumb} className="w-full h-full object-contain" draggable={false} />
              </button>
              <div className="px-3 py-2">
                {ren === p.id ? (
                  <div className="flex gap-1">
                    <input autoFocus value={name} onChange={(e) => setName(e.target.value)} onKeyDown={async (e) => { if (e.key === 'Enter') { await renameProject(p.id, name); setRen(null); reload(); } }}
                      className="flex-1 min-w-0 bg-ink-800 border border-accent rounded px-1.5 h-7 outline-none" />
                    <IconBtn title="OK" onClick={async () => { await renameProject(p.id, name); setRen(null); reload(); }}><Check size={14} /></IconBtn>
                  </div>
                ) : <div className="font-medium truncate">{p.name}</div>}
                <div className="flex items-center mt-1">
                  <span className="text-[11px] text-ink-400 flex-1">{new Date(p.updated).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })}{st.projectId === p.id && ' · geöffnet'}</span>
                  <IconBtn title="Umbenennen" className="w-7 h-7" onClick={() => { setRen(p.id); setName(p.name); }}><Pencil size={13} /></IconBtn>
                  <IconBtn title="Duplizieren" className="w-7 h-7" onClick={async () => { await duplicateProject(p.id); reload(); }}><Copy size={13} /></IconBtn>
                  {confirm === p.id
                    ? <Btn variant="danger" className="h-7" onClick={async () => { await deleteProject(p.id); setConfirm(null); reload(); }}>Löschen?</Btn>
                    : <IconBtn title="Löschen" className="w-7 h-7" onClick={() => setConfirm(p.id)}><Trash2 size={13} /></IconBtn>}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
