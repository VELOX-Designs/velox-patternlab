import { useState } from 'react';
import { Plus, Trash2, Copy, ImageDown, ArrowUp, ArrowDown, X, SortAsc, Wand2, Layers, Palette as PalIcon } from 'lucide-react';
import { useStore } from '../store';
import { PALETTES } from '../engine/library';
import { Btn, Section, TextInput, cx, ColorEditor, IconBtn, Empty } from '../components/ui';
import type { Palette } from '../engine/types';
import { uid, rgbToHsl, hexToRgb, luma } from '../engine/color';
import { applyPaletteToGroups, paletteFromImageFile, paletteFromTexture } from '../lib/actions';
import { useAllTemplates } from './Templates';

export function PalettesGrid() {
  const st = useStore();
  const all = [...PALETTES, ...st.userPalettes];
  return (
    <div className="h-full overflow-y-auto px-6 py-5">
      <div className="flex items-center mb-4">
        <div className="text-[18px] font-semibold flex-1">Farbpaletten</div>
        <Btn variant="primary" onClick={() => {
          const p: Palette = { id: 'u-' + uid(), name: 'Neue Palette', colors: ['#6b7a3a', '#3e4a24', '#5a4630', '#1e1f1a'] };
          st.saveUserPalettes([...st.userPalettes, p]); st.set({ selectedPalette: p.id });
        }}><Plus size={14} />Neue Palette</Btn>
      </div>
      <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))' }}>
        {all.map((p) => (
          <button key={p.id} onClick={() => st.set({ selectedPalette: p.id })}
            className={cx('text-left rounded-xl border bg-ink-850 p-3 transition-colors', st.selectedPalette === p.id ? 'border-accent ring-2 ring-accent/30' : 'border-ink-750 hover:border-ink-500')}>
            <div className="flex h-14 rounded-lg overflow-hidden">{p.colors.map((c, i) => <div key={i} className="flex-1" style={{ background: c }} />)}</div>
            <div className="flex items-center justify-between mt-2">
              <span className="text-[12.5px] font-medium">{p.name}</span>
              <span className="text-[11px] text-ink-400">{p.builtin ? 'Standard' : 'Eigene'} · {p.colors.length}</span>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}

export function PalettePanel() {
  const st = useStore();
  const all = [...PALETTES, ...st.userPalettes];
  const p = all.find((x) => x.id === st.selectedPalette);
  const [sel, setSel] = useState(0);
  const templates = useAllTemplates();
  if (!p) return <Empty icon={<PalIcon size={22} />} title="Palette wählen" text="Paletten sind frei: jede Palette lässt sich auf jedes Muster und jede Textur anwenden." />;
  const editable = !p.builtin;
  const save = (patch: Partial<Palette>) => st.saveUserPalettes(st.userPalettes.map((x) => (x.id === p.id ? { ...x, ...patch } : x)));
  const ensureEditable = (patch: Partial<Palette>) => {
    if (editable) return save(patch);
    const n: Palette = { id: 'u-' + uid(), name: p.name + ' (eigen)', colors: [...p.colors], ...patch };
    st.saveUserPalettes([...st.userPalettes, n]); st.set({ selectedPalette: n.id });
  };
  const colors = p.colors;
  const setColors = (c: string[]) => ensureEditable({ colors: c });
  const i = Math.min(sel, colors.length - 1);
  return (
    <div>
      <Section title="Palette">
        <TextInput value={p.name} onChange={(v) => ensureEditable({ name: v })} className="w-full" />
        {!editable && <p className="text-[11.5px] text-ink-500">Standardpalette – Änderungen erstellen automatisch eine eigene Kopie.</p>}
        <div className="flex flex-wrap gap-1.5">
          {colors.map((c, k) => (
            <button key={k} onClick={() => setSel(k)} style={{ background: c }} className={cx('w-9 h-9 rounded-md border', k === i ? 'border-white ring-2 ring-accent' : 'border-white/10')} />
          ))}
          <button onClick={() => { setColors([...colors, colors[i] ?? '#808080']); setSel(colors.length); }} className="w-9 h-9 rounded-md border border-dashed border-ink-500 text-ink-400 hover:text-ink-100 flex items-center justify-center"><Plus size={15} /></button>
        </div>
        {colors.length > 0 && (
          <>
            <div className="flex gap-1">
              <IconBtn title="Nach links" onClick={() => { if (i > 0) { const c = [...colors]; [c[i - 1], c[i]] = [c[i], c[i - 1]]; setColors(c); setSel(i - 1); } }}><ArrowUp size={14} className="-rotate-90" /></IconBtn>
              <IconBtn title="Nach rechts" onClick={() => { if (i < colors.length - 1) { const c = [...colors]; [c[i + 1], c[i]] = [c[i], c[i + 1]]; setColors(c); setSel(i + 1); } }}><ArrowDown size={14} className="-rotate-90" /></IconBtn>
              <IconBtn title="Farbe entfernen" disabled={colors.length <= 1} onClick={() => { setColors(colors.filter((_, k) => k !== i)); setSel(Math.max(0, i - 1)); }}><X size={14} /></IconBtn>
              <div className="flex-1" />
              <IconBtn title="Nach Helligkeit sortieren" onClick={() => setColors([...colors].sort((a, b) => luma(a) - luma(b)))}><SortAsc size={14} /></IconBtn>
              <IconBtn title="Nach Farbton sortieren" onClick={() => setColors([...colors].sort((a, b) => rgbToHsl(...hexToRgb(a))[0] - rgbToHsl(...hexToRgb(b))[0]))}><Wand2 size={14} /></IconBtn>
            </div>
            <ColorEditor value={colors[i]} onChange={(c) => setColors(colors.map((x, k) => (k === i ? c : x)))} />
          </>
        )}
      </Section>
      <Section title="Anwenden">
        <Btn variant="primary" className="w-full" onClick={() => { st.setPattern({ colors: [...colors] }); st.notify('Palette auf Pattern angewendet'); }}><Layers size={13} />Auf aktuelles Pattern</Btn>
        <Btn className="w-full" disabled={!st.original} onClick={() => applyPaletteToGroups(colors)}>Auf Textur-Farbgruppen</Btn>
      </Section>
      <Section title="Farben übernehmen" defaultOpen={false}>
        <Btn className="w-full" onClick={async () => { const c = await paletteFromImageFile(Math.max(3, colors.length)); if (c) setColors(c); }}><ImageDown size={13} />Aus Bild extrahieren</Btn>
        <Btn className="w-full" disabled={!st.proxy} onClick={() => { const c = paletteFromTexture(Math.max(3, colors.length)); if (c) setColors(c); }}>Aus geladener Textur</Btn>
        <Btn className="w-full" onClick={() => setColors([...st.doc.pattern.colors])}>Aus aktuellem Pattern</Btn>
        <select className="w-full h-8 bg-ink-800 border border-ink-700 rounded-md px-2 text-[12.5px]" value="" onChange={(e) => { const t = templates.find((x) => x.id === e.target.value); if (t) setColors([...t.params.colors]); }}>
          <option value="">Aus Vorlage …</option>
          {templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
      </Section>
      <Section title="Verwalten" defaultOpen={false}>
        <div className="flex gap-2">
          <Btn onClick={() => { const n: Palette = { id: 'u-' + uid(), name: p.name + ' (Kopie)', colors: [...colors] }; st.saveUserPalettes([...st.userPalettes, n]); st.set({ selectedPalette: n.id }); }}><Copy size={13} />Duplizieren</Btn>
          {editable && <Btn variant="danger" onClick={() => { st.saveUserPalettes(st.userPalettes.filter((x) => x.id !== p.id)); st.set({ selectedPalette: null }); }}><Trash2 size={13} />Löschen</Btn>}
        </div>
      </Section>
    </div>
  );
}
