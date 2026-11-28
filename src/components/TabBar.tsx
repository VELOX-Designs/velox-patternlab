import { Plus, X, Image as ImageIcon } from 'lucide-react';
import { useStore } from '../store';
import { switchTab, closeTab, newTab, tabName } from '../lib/tabs';
import { importTexture } from '../lib/actions';
import { cx } from './ui';

export default function TabBar() {
  const tabs = useStore((s) => s.tabs);
  const active = useStore((s) => s.activeTab);
  useStore((s) => s.doc.name); // re-render on rename
  return (
    <div className="h-9 shrink-0 bg-ink-900 border-b border-ink-750 flex items-end px-2 gap-0.5 overflow-x-auto">
      {tabs.map((t) => (
        <div key={t.id} onClick={() => switchTab(t.id)} onAuxClick={(e) => e.button === 1 && closeTab(t.id)}
          className={cx('group h-8 pl-3 pr-1.5 flex items-center gap-2 rounded-t-md cursor-pointer text-[12px] max-w-[220px] border border-b-0',
            t.id === active ? 'bg-ink-950 border-ink-700 text-ink-100' : 'border-transparent text-ink-400 hover:text-ink-100 hover:bg-ink-850')}>
          <ImageIcon size={12} className={t.id === active ? 'text-accent' : ''} />
          <span className="truncate">{tabName(t.id)}</span>
          <button title="Tab schließen" onClick={(e) => { e.stopPropagation(); closeTab(t.id); }}
            className="w-5 h-5 rounded flex items-center justify-center opacity-50 hover:opacity-100 hover:bg-ink-700"><X size={12} /></button>
        </div>
      ))}
      <button title="Weitere Textur öffnen" onClick={async () => { if (useStore.getState().original) await newTab(); importTexture(null, true); }}
        className="h-7 w-7 mb-0.5 rounded flex items-center justify-center text-ink-400 hover:text-ink-100 hover:bg-ink-800"><Plus size={15} /></button>
    </div>
  );
}
