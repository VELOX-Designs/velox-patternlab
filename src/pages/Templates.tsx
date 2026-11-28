import { useState } from 'react';
import { Copy, Trash2, Wand2, ImageDown, Save, Layers, ImageUp } from 'lucide-react';
import { useStore } from '../store';
import { TEMPLATES, CATEGORIES } from '../engine/library';
import { PatternThumb } from '../components/PatternThumb';
import { Btn, cx, TextInput, Section } from '../components/ui';
import GeneratorPanel from '../panels/GeneratorPanel';
import type { Template } from '../engine/types';
import { uid } from '../engine/color';
import { saveAsTemplate, templateFromReferenceFile, uploadPatternImages } from '../lib/actions';

export function useAllTemplates() {
  const user = useStore((s) => s.userTemplates);
  return [...TEMPLATES, ...user];
}

export function TemplatesGrid() {
  const st = useStore();
  const all = useAllTemplates();
  const [cat, setCat] = useState<string>('Alle');
  const [q, setQ] = useState('');
  const list = all.filter((t) => (cat === 'Alle' || t.category === cat || (cat === 'Meine' && !t.builtin)) && t.name.toLowerCase().includes(q.toLowerCase()));
  const active = st.selectedTemplate;
  return (
    <div className="h-full flex flex-col">
      <div className="px-6 pt-5 pb-3 flex items-center gap-3 flex-wrap">
        <div className="text-[18px] font-semibold mr-2">Vorlagen</div>
        <div className="flex gap-1 flex-wrap">
          {['Alle', ...CATEGORIES, 'Meine'].map((c) => (
            <button key={c} onClick={() => setCat(c)} className={cx('h-7 px-3 rounded-full text-[12px] border transition-colors', cat === c ? 'bg-accent text-ink-950 border-accent' : 'border-ink-700 text-ink-300 hover:text-ink-100 hover:border-ink-500')}>{c}</button>
          ))}
        </div>
        <TextInput value={q} onChange={setQ} placeholder="Suchen …" className="ml-auto w-48" />
        <Btn variant="primary" onClick={() => uploadPatternImages(true).then((m) => m.length && setCat('Meine'))}><ImageUp size={14} />Eigene Vorlagen hochladen</Btn>
      </div>
      <div className="flex-1 overflow-y-auto px-6 pb-6">
        <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))' }}>
          {list.map((t) => (
            <button key={t.id} onClick={() => { st.set({ selectedTemplate: t.id }); st.setPattern({ ...t.params }); }}
              className={cx('group text-left rounded-xl overflow-hidden border bg-ink-850 transition-all hover:-translate-y-0.5', active === t.id ? 'border-accent ring-2 ring-accent/30' : 'border-ink-750 hover:border-ink-500')}>
              <PatternThumb params={t.params} size={200} fluid className="block" />
              <div className="px-3 py-2">
                <div className="text-[12.5px] font-medium truncate">{t.name}</div>
                <div className="flex items-center justify-between mt-1">
                  <span className="text-[11px] text-ink-400">{t.builtin ? t.category : 'Meine · ' + t.category}</span>
                  <span className="flex gap-0.5">{t.params.colors.slice(0, 6).map((c, i) => <span key={i} className="w-2.5 h-2.5 rounded-sm" style={{ background: c }} />)}</span>
                </div>
              </div>
            </button>
          ))}
        </div>
        {!list.length && <div className="text-ink-400 py-10 text-center">Keine Vorlagen in dieser Kategorie.</div>}
      </div>
    </div>
  );
}

export function TemplatePanel() {
  const st = useStore();
  const all = useAllTemplates();
  const t = all.find((x) => x.id === st.selectedTemplate);
  const [name, setName] = useState('');
  const dup = (src: Template) => {
    const n: Template = { ...src, id: 'u-' + uid(), name: src.name + ' (Kopie)', builtin: false, params: { ...st.doc.pattern } };
    st.saveUserTemplates([...st.userTemplates, n]);
    st.set({ selectedTemplate: n.id });
    st.notify('Vorlage dupliziert');
  };
  const saveOver = () => {
    if (!t || t.builtin) return;
    st.saveUserTemplates(st.userTemplates.map((x) => (x.id === t.id ? { ...x, name: name || x.name, params: { ...st.doc.pattern } } : x)));
    st.notify('Vorlage gespeichert');
  };
  return (
    <div>
      <div className="p-4 border-b border-ink-750 space-y-3">
        {t ? (
          <>
            <div className="flex gap-3 items-center">
              <PatternThumb params={st.doc.pattern} size={72} className="rounded-lg border border-ink-700" />
              <div className="min-w-0">
                <div className="font-semibold truncate">{t.name}</div>
                <div className="text-[11.5px] text-ink-400">{t.category}{t.builtin ? ' · Standardvorlage' : ' · Eigene Vorlage'}</div>
              </div>
            </div>
            {!t.builtin && <TextInput value={name || t.name} onChange={setName} className="w-full" />}
            <div className="grid grid-cols-2 gap-1.5">
              <Btn variant="primary" onClick={() => st.setPage('generator')}><Wand2 size={13} />Im Generator</Btn>
              <Btn onClick={() => { st.update({ apply: { ...st.doc.apply, enabled: true } }); st.setPage('texture'); }} disabled={!st.original}><Layers size={13} />Auf Textur</Btn>
              <Btn onClick={() => dup(t)}><Copy size={13} />Duplizieren</Btn>
              {t.builtin ? <Btn onClick={() => saveAsTemplate(t.name + ' (eigen)')}><Save size={13} />Speichern</Btn> : <Btn onClick={saveOver}><Save size={13} />Speichern</Btn>}
              {!t.builtin && <Btn variant="danger" onClick={() => { st.saveUserTemplates(st.userTemplates.filter((x) => x.id !== t.id)); st.set({ selectedTemplate: null }); }}><Trash2 size={13} />Löschen</Btn>}
            </div>
          </>
        ) : <p className="text-ink-400 text-[12.5px]">Wähle links eine Vorlage. Farben und Stil kannst du hier direkt anpassen und als eigene Vorlage speichern.</p>}
        <Btn className="w-full" title="Erstellt eine Vorlage mit den Farben eines Camo-Referenzbildes" onClick={async () => {
          const params = await templateFromReferenceFile();
          if (!params) return;
          const n: Template = { id: 'u-' + uid(), name: 'Aus Referenzbild', category: 'Custom', params };
          st.saveUserTemplates([...st.userTemplates, n]);
          st.set({ selectedTemplate: n.id }); st.setPattern(n.params);
          st.notify('Vorlage aus Referenzbild erstellt');
        }}><ImageDown size={13} />Vorlage aus Referenzbild</Btn>
      </div>
      {t && <GeneratorPanel compact />}
      {!t && <Section title="Tipp" defaultOpen><p className="text-[12px] text-ink-400">Jede Vorlage ist nur ein Startpunkt: Stil, Farben, Seed und Formen sind komplett veränderbar.</p></Section>}
    </div>
  );
}
