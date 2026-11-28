import { ImageUp, Wand2, LayoutTemplate, FolderOpen, Palette, ArrowRight } from 'lucide-react';
import { useStore } from '../store';
import { importTexture } from '../lib/actions';
import { TEMPLATES } from '../engine/library';
import { PatternThumb } from '../components/PatternThumb';
import { useProjects } from './Projects';
import { openProject } from '../lib/persist';
import { Logo } from '../components/Logo';

export default function Dashboard() {
  const st = useStore();
  const { list } = useProjects();
  const cards = [
    { icon: <ImageUp size={20} />, title: 'Textur importieren', text: 'UV-Map oder Muster laden – Farben werden automatisch getrennt.', on: () => importTexture() },
    { icon: <Wand2 size={20} />, title: 'Neues Pattern', text: 'Camouflage, Woodland, Digital & mehr generieren.', on: () => st.setPage('generator') },
    { icon: <LayoutTemplate size={20} />, title: 'Vorlagen', text: `${TEMPLATES.length}+ Vorlagen als Startpunkt.`, on: () => st.setPage('templates') },
    { icon: <Palette size={20} />, title: 'Farbpaletten', text: 'Eigene Paletten bauen und überall anwenden.', on: () => st.setPage('palettes') },
  ];
  return (
    <div className="h-full overflow-y-auto">
      <div className="max-w-6xl mx-auto px-8 py-8">
        <div className="flex items-center gap-4 mb-8">
          <Logo size={52} />
          <div>
            <div className="text-[24px] font-bold tracking-tight">PatternLab <span className="text-ink-400 font-normal">– Texture & Color Studio</span></div>
            <div className="text-ink-400">Muster erstellen, Farben gezielt trennen und auf Texturen übertragen. Alles läuft lokal auf deinem PC.</div>
          </div>
        </div>
        <div className="grid grid-cols-4 gap-4 mb-10">
          {cards.map((c) => (
            <button key={c.title} onClick={c.on} className="text-left p-5 rounded-xl bg-ink-850 border border-ink-750 hover:border-accent/60 hover:bg-ink-800 transition-colors group">
              <div className="w-10 h-10 rounded-lg bg-accent/12 text-accent flex items-center justify-center mb-3" style={{ background: 'color-mix(in srgb, var(--accent) 14%, transparent)' }}>{c.icon}</div>
              <div className="font-semibold flex items-center gap-1">{c.title}<ArrowRight size={14} className="opacity-0 group-hover:opacity-100 transition-opacity" /></div>
              <div className="text-[12px] text-ink-400 mt-1">{c.text}</div>
            </button>
          ))}
        </div>
        <div className="flex items-center mb-3"><div className="font-semibold flex-1">Zuletzt bearbeitet</div><button className="text-accent text-[12px] hover:underline" onClick={() => st.setPage('projects')}>Alle Projekte</button></div>
        {list.length ? (
          <div className="grid grid-cols-5 gap-3 mb-10">
            {list.slice(0, 5).map((p) => (
              <button key={p.id} onClick={async () => { st.set({ busy: 'Projekt wird geöffnet …' }); await openProject(p.id); st.set({ busy: null, page: useStore.getState().original ? 'texture' : 'generator' }); }}
                className="rounded-xl overflow-hidden border border-ink-750 bg-ink-850 hover:border-ink-500 text-left">
                <div className="aspect-[4/3] checker"><img src={p.thumb} className="w-full h-full object-contain" /></div>
                <div className="px-3 py-2 text-[12.5px] truncate">{p.name}</div>
              </button>
            ))}
          </div>
        ) : <div className="rounded-xl border border-dashed border-ink-700 p-6 text-ink-400 mb-10 flex items-center gap-3"><FolderOpen size={18} />Noch keine gespeicherten Projekte. Ziehe einfach ein Bild ins Fenster, um loszulegen.</div>}
        <div className="flex items-center mb-3"><div className="font-semibold flex-1">Beliebte Vorlagen</div><button className="text-accent text-[12px] hover:underline" onClick={() => st.setPage('templates')}>Alle Vorlagen</button></div>
        <div className="grid grid-cols-6 gap-3">
          {TEMPLATES.filter((_, i) => i % 3 === 0).slice(0, 12).map((t) => (
            <button key={t.id} onClick={() => { st.set({ selectedTemplate: t.id }); st.setPattern({ ...t.params }); st.setPage('templates'); }} className="rounded-lg overflow-hidden border border-ink-750 hover:border-accent/60">
              <PatternThumb params={t.params} size={160} fluid />
              <div className="px-2 py-1.5 text-[11.5px] text-left truncate bg-ink-850">{t.name}</div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
