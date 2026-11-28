import { Dice5, Sparkles, Plus, X, ArrowUp, ArrowDown, ImageDown, Save, Shuffle, Layers, ImageUp, Undo2 } from 'lucide-react';
import { useStore } from '../store';
import { Btn, Section, Slider, Toggle, Segmented, Select, NumInput, IconBtn, TextInput } from '../components/ui';
import { STYLES, randomParams } from '../engine/patterns';
import { PALETTES } from '../engine/library';
import { paletteFromImageFile, paletteFromTexture, saveAsTemplate, uploadPatternImages } from '../lib/actions';
import type { PatternParams } from '../engine/types';
import { useState } from 'react';

export default function GeneratorPanel({ compact }: { compact?: boolean }) {
  const st = useStore();
  const P = st.doc.pattern;
  const isImg = P.style === 'image';
  const set = (p: Partial<PatternParams>) => st.setPattern(p);
  const [tplName, setTplName] = useState('');
  const pals = [...PALETTES, ...st.userPalettes];
  const setColor = (i: number, c: string) => set({ colors: P.colors.map((x, j) => (j === i ? c : x)) });
  const move = (i: number, d: number) => {
    const j = i + d; if (j < 0 || j >= P.colors.length) return;
    const c = [...P.colors]; [c[i], c[j]] = [c[j], c[i]]; set({ colors: c });
  };
  // image templates map colors by index onto the colors found in the image: keep the length fixed
  const applyColors = (cols: string[]) => set({ colors: isImg ? (P.imageColors ?? []).map((orig, i) => cols[i % cols.length] ?? orig) : cols });
  return (
    <div>
      <div className="p-4 border-b border-ink-750 flex gap-2">
        {isImg
          ? <Btn variant="primary" className="flex-1 h-9" onClick={() => uploadPatternImages(false)}><ImageUp size={15} />Anderes Bild laden</Btn>
          : <Btn variant="primary" className="flex-1 h-9" onClick={() => set({ seed: Math.floor(Math.random() * 99999) })}><Sparkles size={15} />Generate Pattern</Btn>}
        <Btn className="h-9" title="Zufällige Einstellungen und Farben" onClick={() => { st.setPattern({ ...randomParams(), size: P.size }); }}><Dice5 size={15} />Randomize</Btn>
      </div>
      <Section title="Stil" icon={<Layers size={13} />}>
        <div className="grid grid-cols-2 gap-1.5">
          {STYLES.map((s) => (
            <button key={s.id} onClick={() => (s.id === 'image' && !P.imageId ? uploadPatternImages(false) : set({ style: s.id }))}
              className={'h-8 rounded-md text-[12px] border transition-colors ' + (P.style === s.id ? 'bg-accent/15 border-accent/50 text-accent' : 'bg-ink-800 border-ink-700 text-ink-200 hover:border-ink-500')}>{s.name}</button>
          ))}
        </div>
        {isImg && <p className="text-[11.5px] text-ink-500">Eigenes Bild als Muster. Die Farben unten sind die im Bild gefundenen Farben – ändere sie, und das Bild wird umgefärbt (Struktur bleibt).</p>}
      </Section>
      <Section title="Farben" right={<span className="text-[11px] text-ink-400">{P.colors.length}</span>}>
        <div className="space-y-1.5">
          {P.colors.map((c, i) => (
            <div key={i} className="flex items-center gap-2">
              {isImg && <span title="Farbe im Bild" className="w-5 h-7 rounded border border-white/10 shrink-0" style={{ background: P.imageColors?.[i] }} />}
              <input type="color" value={c} onChange={(e) => setColor(i, e.target.value)} className="w-8 h-7" />
              <input value={c.toUpperCase()} onChange={(e) => /^#[0-9a-f]{6}$/i.test(e.target.value) && setColor(i, e.target.value.toLowerCase())}
                className="h-7 flex-1 bg-ink-800 border border-ink-700 rounded px-2 font-mono text-[12px] outline-none focus:border-accent min-w-0" />
              {isImg
                ? <IconBtn title="Originalfarbe" className="w-6 h-6" onClick={() => setColor(i, P.imageColors?.[i] ?? c)}><Undo2 size={12} /></IconBtn>
                : <>
                  <span className="text-[10.5px] text-ink-500 w-10">{i === 0 ? 'Basis' : 'Ebene ' + i}</span>
                  <IconBtn title="Nach oben" className="w-6 h-6" onClick={() => move(i, -1)}><ArrowUp size={12} /></IconBtn>
                  <IconBtn title="Nach unten" className="w-6 h-6" onClick={() => move(i, 1)}><ArrowDown size={12} /></IconBtn>
                  <IconBtn title="Entfernen" className="w-6 h-6" disabled={P.colors.length <= 2} onClick={() => set({ colors: P.colors.filter((_, j) => j !== i) })}><X size={12} /></IconBtn>
                </>}
            </div>
          ))}
        </div>
        <div className="flex gap-1.5 flex-wrap">
          {!isImg && <Btn disabled={P.colors.length >= 8} onClick={() => set({ colors: [...P.colors, P.colors[P.colors.length - 1]] })}><Plus size={13} />Farbe</Btn>}
          {!isImg && <Btn title="Farbreihenfolge mischen" onClick={() => set({ colors: [...P.colors].sort(() => Math.random() - 0.5) })}><Shuffle size={13} /></Btn>}
          {isImg && <Btn onClick={() => set({ colors: [...(P.imageColors ?? P.colors)] })}><Undo2 size={13} />Originalfarben</Btn>}
          <Btn title="Farben aus einem Bild (z. B. Camo-Referenz) übernehmen" onClick={async () => { const c = await paletteFromImageFile(P.colors.length); if (c) { applyColors(c.reverse()); st.notify('Farben aus Bild übernommen'); } }}><ImageDown size={13} />Aus Bild</Btn>
          {st.proxy && <Btn title="Farben aus der geladenen Textur" onClick={() => { const c = paletteFromTexture(P.colors.length); if (c) applyColors(c.reverse()); }}>Aus Textur</Btn>}
        </div>
        <Select value="" onChange={(id) => { const p = pals.find((x) => x.id === id); if (p) applyColors([...p.colors]); }} className="w-full"
          options={[{ id: '', label: 'Palette anwenden …' }, ...pals.map((p) => ({ id: p.id, label: p.name }))]} />
      </Section>
      {isImg ? (
        <Section title="Bild">
          <Toggle label="Nahtlos machen (Kanten verblenden)" value={P.tileable} onChange={(v) => set({ tileable: v })} />
          <Slider label="Kontrast" value={P.contrast} min={-0.8} max={1} step={0.01} def={0} onChange={(v) => set({ contrast: v })} fmt={(v) => Math.round(v * 100) + '%'} />
          <div>
            <div className="text-[12px] text-ink-300 mb-1">Spiegeln / Symmetrie</div>
            <Segmented value={P.symmetry} onChange={(v) => set({ symmetry: v })} options={[{ id: 'none', label: 'Aus' }, { id: 'x', label: 'Horiz.' }, { id: 'y', label: 'Vert.' }, { id: 'xy', label: 'Beide' }]} />
          </div>
        </Section>
      ) : (
        <Section title="Form & Größe">
          <Slider label="Mustergröße (Skalierung)" value={P.scale} min={0.2} max={4} step={0.01} def={1} onChange={(v) => set({ scale: v })} fmt={(v) => v.toFixed(2) + '×'} />
          <div>
            <div className="text-[12px] text-ink-300 mb-1">Größe der Formen</div>
            <Segmented value={P.shapeSize} onChange={(v) => set({ shapeSize: v })} options={[{ id: 'small', label: 'Klein' }, { id: 'medium', label: 'Mittel' }, { id: 'large', label: 'Groß' }, { id: 'mixed', label: 'Gemischt' }]} />
          </div>
          <Slider label="Detailgrad" value={P.detail} min={0} max={1} step={0.01} onChange={(v) => set({ detail: v })} fmt={(v) => Math.round(v * 100) + '%'} />
          <Slider label="Dichte" value={P.density} min={0} max={1} step={0.01} onChange={(v) => set({ density: v })} fmt={(v) => Math.round(v * 100) + '%'} />
          <Slider label="Zufälligkeit" value={P.randomness} min={0} max={1} step={0.01} onChange={(v) => set({ randomness: v })} fmt={(v) => Math.round(v * 100) + '%'} />
          <Slider label="Kontrast" value={P.contrast} min={-0.8} max={1} step={0.01} def={0} onChange={(v) => set({ contrast: v })} fmt={(v) => Math.round(v * 100) + '%'} />
          <Slider label="Kantenweichheit" value={P.softness} min={0} max={1} step={0.01} onChange={(v) => set({ softness: v })} fmt={(v) => Math.round(v * 100) + '%'} />
          <Slider label="Stoff-Körnung" value={P.grain} min={0} max={1} step={0.01} onChange={(v) => set({ grain: v })} fmt={(v) => Math.round(v * 100) + '%'} />
          {(P.style === 'digital' || P.style === 'pixel') && <Slider label="Pixelgröße" value={P.pixelSize} min={2} max={64} onChange={(v) => set({ pixelSize: v })} fmt={(v) => v + 'px'} />}
        </Section>
      )}
      {!compact && (
        <Section title={isImg ? 'Kachel' : 'Kachel & Seed'}>
          {!isImg && <>
            <div>
              <div className="text-[12px] text-ink-300 mb-1">Symmetrie</div>
              <Segmented value={P.symmetry} onChange={(v) => set({ symmetry: v })} options={[{ id: 'none', label: 'Aus' }, { id: 'x', label: 'Horiz.' }, { id: 'y', label: 'Vert.' }, { id: 'xy', label: 'Beide' }]} />
            </div>
            <Toggle label="Nahtlos wiederholbar (Kachel)" value={P.tileable} onChange={(v) => set({ tileable: v })} />
            <div className="flex gap-2 items-end">
              <label className="flex-1 text-[12px] text-ink-300">Seed<NumInput value={P.seed} min={0} max={9999999} onChange={(v) => set({ seed: Math.round(v) })} className="mt-1" /></label>
              <Btn title="Neuer Seed" onClick={() => set({ seed: Math.floor(Math.random() * 99999) })}><Dice5 size={14} /></Btn>
            </div>
          </>}
          <div>
            <div className="text-[12px] text-ink-300 mb-1">Kachelgröße</div>
            <Segmented value={String(P.size)} onChange={(v) => set({ size: parseInt(v) })} options={['512', '1024', '2048', '4096'].map((s) => ({ id: s, label: s }))} />
          </div>
          <div className="flex gap-2">
            <TextInput value={tplName} onChange={setTplName} placeholder="Name der Vorlage" className="flex-1" onEnter={() => { saveAsTemplate(tplName || undefined); setTplName(''); }} />
            <Btn onClick={() => { saveAsTemplate(tplName || undefined); setTplName(''); }}><Save size={13} />Speichern</Btn>
          </div>
        </Section>
      )}
    </div>
  );
}
