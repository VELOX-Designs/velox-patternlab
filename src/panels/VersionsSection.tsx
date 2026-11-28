import { useState } from 'react';
import { History, RotateCcw, Trash2, Save } from 'lucide-react';
import { useStore } from '../store';
import { Section, Btn, IconBtn, TextInput, cx } from '../components/ui';
import { addVersion, restoreVersion, deleteVersion } from '../lib/tabs';

export default function VersionsSection() {
  const versions = useStore((s) => s.versions);
  const [name, setName] = useState('');
  const fmt = (t: number) => new Date(t).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  return (
    <Section title="Versionen" icon={<History size={13} />} right={<span className="text-[11px] text-ink-400">{versions.length}</span>}>
      <div className="flex gap-2">
        <TextInput value={name} onChange={setName} placeholder="Name (optional)" className="flex-1" onEnter={() => { addVersion(name); setName(''); }} />
        <Btn onClick={() => { addVersion(name); setName(''); }}><Save size={13} />Speichern</Btn>
      </div>
      <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1 -mr-1">
        {[...versions].reverse().map((v) => (
          <div key={v.id} className={cx('flex items-center gap-2 rounded-lg border p-1.5', v.auto ? 'border-accent/30 bg-accent/5' : 'border-ink-750 bg-ink-850')}>
            <div className="w-12 h-12 rounded checker overflow-hidden shrink-0 flex items-center justify-center">
              {v.thumb ? <img src={v.thumb} className="w-full h-full object-contain" /> : <span className="text-[9px] text-ink-400">ORIG</span>}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[12.5px] font-medium truncate">{v.name}</div>
              <div className="text-[11px] text-ink-400">{fmt(v.time)}</div>
            </div>
            <Btn className="h-7 px-2" onClick={() => restoreVersion(v.id)} title="Diesen Stand laden (Strg+Z geht zurück)"><RotateCcw size={12} />Laden</Btn>
            {!v.auto && <IconBtn title="Version löschen" className="w-7 h-7" onClick={() => deleteVersion(v.id)}><Trash2 size={13} /></IconBtn>}
          </div>
        ))}
      </div>
      <p className="text-[11.5px] text-ink-500">„Original“ ist immer der Stand direkt nach dem Import. Beim Export wird automatisch eine Version angelegt.</p>
    </Section>
  );
}
