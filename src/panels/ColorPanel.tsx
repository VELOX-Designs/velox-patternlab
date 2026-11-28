import { useState } from 'react';
import { Move, Focus, RotateCcw, RotateCw, FlipHorizontal, FlipVertical, Undo2, Merge, Split, Trash2, Pencil, Eye, EyeOff, ChevronRight, Wand2, ScanSearch, Layers, Palette as PalIcon, Brush, ImageUp, Check, X } from 'lucide-react';
import { useStore } from '../store';
import { Btn, IconBtn, Section, Slider, Toggle, ColorEditor, Swatch, Segmented, Select, cx, TextInput } from '../components/ui';
import { mergeGroups, splitGroup, finalize } from '../engine/segment';
import { groupTarget } from '../engine/recolor';
import { labToHex } from '../engine/color';
import { PALETTES } from '../engine/library';
import { applyPaletteToGroups, maskFromSelected, applyCrop, rotateTexture, flipTexture, restorePristine, importTexture, imageOntoTexture, paintPatternMode } from '../lib/actions';
import type { ColorGroup } from '../engine/types';
import { PatternThumb } from '../components/PatternThumb';
import VersionsSection from './VersionsSection';

let shadeT: number | undefined;

function GroupRow({ g, open, onToggle }: { g: ColorGroup; open: boolean; onToggle: () => void }) {
  const st = useStore();
  const sel = st.selected.includes(g.id);
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(g.name);
  const up = (p: Partial<ColorGroup>) => st.updateGroup(g.id, p);
  const out = labToHex(groupTarget(g));
  const changed = g.target !== null || g.brightness || g.saturation || g.contrast || g.hue;
  const palette = st.doc.pattern.colors;
  return (
    <div className={cx('rounded-lg border transition-colors', sel ? 'border-accent/60 bg-accent/5' : 'border-ink-750 bg-ink-850', !g.enabled && 'opacity-55')}>
      <div className="flex items-center gap-2 px-2 h-11">
        <input type="checkbox" checked={sel} title="Für Zusammenführen / Pattern / Maske auswählen"
          onChange={() => st.set({ selected: sel ? st.selected.filter((i) => i !== g.id) : [...st.selected, g.id] })} className="accent-[var(--accent)]" />
        <div className="relative w-9 h-7 shrink-0 cursor-pointer" onClick={onToggle} title="Original → Neu">
          <div className="absolute inset-0 rounded-md border border-white/10" style={{ background: `linear-gradient(135deg, ${g.orig} 50%, ${out} 50%)` }} />
        </div>
        <div className="flex-1 min-w-0 cursor-pointer" onClick={onToggle}>
          {renaming ? (
            <input autoFocus value={name} onChange={(e) => setName(e.target.value)} onClick={(e) => e.stopPropagation()}
              onBlur={() => { up({ name: name || g.name, renamed: true }); setRenaming(false); }}
              onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
              className="w-full bg-ink-800 border border-accent rounded px-1 text-[12.5px] outline-none" />
          ) : (
            <div className="text-[12.5px] font-medium truncate flex items-center gap-1" onDoubleClick={(e) => { e.stopPropagation(); setName(g.name); setRenaming(true); }} title="Doppelklick = umbenennen">
              {g.kind === 'pick' && <span className="text-[10px] px-1 rounded bg-accent/20 text-accent">PIPETTE</span>}
              {g.background && <span className="text-[10px] px-1 rounded bg-ink-600 text-ink-200" title="Hintergrund der UV-Map – wird bei „Pattern auf alle Gruppen“ ausgelassen">BG</span>}
              {g.name}{changed ? <span className="w-1.5 h-1.5 rounded-full bg-accent inline-block" /> : null}
            </div>
          )}
          <div className="text-[11px] text-ink-400 font-mono">{g.orig.toUpperCase()} · {(g.share * 100).toFixed(1)}%</div>
        </div>
        <IconBtn title="Solo – nur diese Gruppe im Bild hervorheben" active={st.solo === g.id} onClick={() => st.set({ solo: st.solo === g.id ? null : g.id })} className="w-7 h-7"><Focus size={13} /></IconBtn>
        <IconBtn title={g.enabled ? 'Gruppe deaktivieren' : 'Gruppe aktivieren'} onClick={() => up({ enabled: !g.enabled })} className="w-7 h-7">{g.enabled ? <Eye size={14} /> : <EyeOff size={14} />}</IconBtn>
        <ChevronRight size={14} className={cx('text-ink-400 transition-transform cursor-pointer', open && 'rotate-90')} onClick={onToggle} />
      </div>
      {open && (
        <div className="px-3 pb-3 pt-1 space-y-3 border-t border-ink-750 fadein">
          <div className="text-[11px] text-ink-400 flex items-center justify-between">
            <span>Neue Farbe <button className="ml-2 text-ink-300 hover:text-accent inline-flex items-center gap-1" onClick={() => { setName(g.name); setRenaming(true); }}><Pencil size={11} />umbenennen</button></span>
            {g.target && <button className="text-accent hover:underline" onClick={() => up({ target: null })}>Originalfarbe</button>}
          </div>
          <ColorEditor value={g.target ?? g.orig} onChange={(hex) => up({ target: hex })} />
          {palette.length > 0 && (
            <div>
              <div className="text-[11px] text-ink-400 mb-1">Ersetzen durch Palettenfarbe</div>
              <div className="flex flex-wrap gap-1.5">{palette.map((c, i) => <Swatch key={i} color={c} onClick={() => up({ target: c })} active={g.target === c} />)}</div>
            </div>
          )}
          <Slider label="Helligkeit" value={g.brightness} min={-100} max={100} def={0} onChange={(v) => up({ brightness: v })} />
          <Slider label="Sättigung" value={g.saturation} min={-100} max={100} def={0} onChange={(v) => up({ saturation: v })} />
          <Slider label="Kontrast" value={g.contrast} min={-100} max={100} def={0} onChange={(v) => up({ contrast: v })} />
          <Slider label="Farbton" value={g.hue} min={-180} max={180} def={0} onChange={(v) => up({ hue: v })} fmt={(v) => v + '°'} />
          {g.kind === 'pick' && (
            <Slider label="Pipetten-Toleranz (ΔE)" value={g.tol ?? 15} min={1} max={60} onChange={(v) => {
              const li = st.li!; st.setGroups(finalize(li, st.doc.groups.map((x) => (x.id === g.id ? { ...x, tol: v } : x))), false);
            }} />
          )}
          <div className="flex gap-1.5 flex-wrap">
            <Btn onClick={() => up({ target: null, brightness: 0, saturation: 0, contrast: 0, hue: 0 })}><Undo2 size={13} />Zurücksetzen</Btn>
            {g.kind === 'cluster' && <Btn onClick={() => st.setGroups(splitGroup(st.li!, st.doc.groups, g.id))} title="In 2 Farbtöne aufteilen"><Split size={13} />Aufteilen</Btn>}
            <Btn variant="danger" title="Gruppe entfernen (Pixel gehen an Nachbargruppen)" onClick={() => st.setGroups(finalize(st.li!, st.doc.groups.filter((x) => x.id !== g.id)))}><Trash2 size={13} /></Btn>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ColorPanel() {
  const st = useStore();
  const { doc } = st;
  const [open, setOpen] = useState<string | null>(null);
  const [palId, setPalId] = useState(PALETTES[0].id);
  const pals = [...PALETTES, ...st.userPalettes];
  if (!st.original) return (
    <div className="p-5 text-ink-400 text-[12.5px] space-y-3">
      <p>Lade eine Textur, UV-Map oder ein Muster. Die Farben werden automatisch in Gruppen getrennt.</p>
      <Btn variant="primary" onClick={() => importTexture()}><ImageUp size={14} />Bild importieren</Btn>
    </div>
  );
  const tolPreset = st.tolerance <= 8 ? 'low' : st.tolerance <= 18 ? 'mid' : st.tolerance <= 32 ? 'high' : 'custom';
  return (
    <div>
      <Section title="Farbgruppen" icon={<Layers size={13} />} right={<span className="text-[11px] text-ink-400">{doc.groups.length}</span>}>
        <Slider label="Anzahl Farbgruppen" value={doc.groupCount} min={2} max={24} onChange={(v) => st.update({ groupCount: v }, false)} />
        <div className="flex gap-2">
          <Btn variant="primary" className="flex-1" onClick={() => st.analyze()}><ScanSearch size={14} />Neu analysieren</Btn>
          <Btn disabled={st.selected.length < 2} title="Ausgewählte Gruppen zusammenführen" onClick={() => { st.setGroups(mergeGroups(st.li!, doc.groups, st.selected)); st.set({ selected: [] }); }}><Merge size={14} />Merge</Btn>
        </div>
        <Toggle label="Kleine Farbdetails erhalten" value={doc.detail} onChange={(v) => st.update({ detail: v }, false)} hint="Fügt Gruppen für kleine, deutlich andere Farben hinzu (Nähte, Logos, Highlights)" />
        <Slider label="Licht & Schatten ignorieren" value={doc.shade} min={0} max={1} step={0.05} def={0.6} onChange={(v) => { st.update({ shade: v }, false); clearTimeout(shadeT); shadeT = window.setTimeout(() => st.analyze(), 350); }} fmt={(v) => Math.round(v * 100) + '%'} />
        <Slider label="Kantenweichheit der Gruppen" value={doc.softEdges} min={0} max={20} onChange={(v) => st.update({ softEdges: v })} />
        <div className="space-y-1.5 max-h-[52vh] overflow-y-auto pr-1 -mr-1">
          {doc.groups.map((g) => <GroupRow key={g.id} g={g} open={open === g.id} onToggle={() => setOpen(open === g.id ? null : g.id)} />)}
        </div>
        <div className="flex gap-2">
          <Btn className="flex-1" onClick={() => st.setGroups(doc.groups.map((g) => ({ ...g, target: null, brightness: 0, saturation: 0, contrast: 0, hue: 0, enabled: true })))}><Undo2 size={13} />Alle Farben zurück</Btn>
          <Btn onClick={() => st.set({ selected: st.selected.length ? [] : doc.groups.map((g) => g.id) })}>{st.selected.length ? 'Keine' : 'Alle'}</Btn>
        </div>
      </Section>

      <VersionsSection />

      <Section title="Pipette & Toleranz" icon={<Wand2 size={13} />} defaultOpen={false}>
        <p className="text-[12px] text-ink-400">Pipette wählen (I) und ins Bild klicken: alle ähnlichen Farben werden zu einer eigenen Gruppe.</p>
        <Segmented value={tolPreset} onChange={(v) => v !== 'custom' && st.set({ tolerance: { low: 6, mid: 15, high: 28 }[v] })}
          options={[{ id: 'low', label: 'Niedrig' }, { id: 'mid', label: 'Mittel' }, { id: 'high', label: 'Hoch' }, { id: 'custom', label: 'Indiv.' }]} />
        <Slider label="Toleranz (ΔE)" value={st.tolerance} min={1} max={60} onChange={(v) => st.set({ tolerance: v })} />
        <Btn active={st.tool === 'pipette'} onClick={() => st.set({ tool: 'pipette' })}><Wand2 size={13} />Pipette aktivieren</Btn>
      </Section>

      <Section title="Palette anwenden" icon={<PalIcon size={13} />} defaultOpen={false}>
        <Select value={palId} onChange={setPalId} className="w-full" options={pals.map((p) => ({ id: p.id, label: p.name }))} />
        <div className="flex gap-1">{pals.find((p) => p.id === palId)?.colors.map((c, i) => <div key={i} className="h-6 flex-1 rounded" style={{ background: c }} />)}</div>
        <div className="flex gap-2">
          <Btn variant="primary" className="flex-1" onClick={() => applyPaletteToGroups(pals.find((p) => p.id === palId)!.colors)}>Auf alle Gruppen</Btn>
          <Btn disabled={!st.selected.length} onClick={() => applyPaletteToGroups(pals.find((p) => p.id === palId)!.colors, true)}>Nur Auswahl</Btn>
        </div>
        <Btn className="w-full" onClick={() => applyPaletteToGroups(doc.pattern.colors)}>Farben des aktuellen Patterns übernehmen</Btn>
        <p className="text-[11.5px] text-ink-500">Farben werden nach Helligkeit zugeordnet – Licht, Schatten und Struktur bleiben erhalten.</p>
      </Section>

      <Section title="Pattern auf Textur" icon={<Layers size={13} />} defaultOpen={false}>
        <Toggle label="Pattern übertragen" value={doc.apply.enabled} onChange={(v) => st.update({ apply: { ...doc.apply, enabled: v } })} />
        <div className="grid grid-cols-2 gap-1.5">
          <Btn onClick={imageOntoTexture} title="Eigenes Bild laden und direkt auf die Textur legen"><ImageUp size={13} />Bild auf Textur</Btn>
          <Btn onClick={paintPatternMode} title="Muster nur dort, wo du malst"><Brush size={13} />Aufmalen</Btn>
        </div>
        <div className="flex gap-3 items-center">
          <PatternThumb params={doc.pattern} size={64} className="rounded-md border border-ink-700" />
          <div className="flex-1 space-y-1.5">
            <Btn className="w-full" onClick={() => st.setPage('generator')}>Pattern bearbeiten</Btn>
            <Btn className="w-full" onClick={() => st.setPage('templates')}>Vorlage wählen</Btn>
          </div>
        </div>
        <Slider label="Intensität" value={doc.apply.intensity} min={0} max={1} step={0.01} onChange={(v) => st.update({ apply: { ...doc.apply, intensity: v } })} fmt={(v) => Math.round(v * 100) + '%'} />
        <Slider label="Pattern-Größe" value={doc.apply.scale} min={0.05} max={4} step={0.01} onChange={(v) => st.update({ apply: { ...doc.apply, scale: v } })} fmt={(v) => v.toFixed(2) + '×'} />
        <Slider label="Drehung" value={doc.apply.rotation} min={-180} max={180} def={0} onChange={(v) => st.update({ apply: { ...doc.apply, rotation: v } })} fmt={(v) => v + '°'} />
        <Segmented value={doc.apply.tile === false ? 'once' : 'tile'} onChange={(v) => st.update({ apply: { ...doc.apply, tile: v === 'tile' } })}
          options={[{ id: 'tile', label: 'Kacheln' }, { id: 'once', label: 'Einmal (Aufkleber)' }]} />
        <Slider label="Position X" value={doc.apply.offsetX ?? 0.5} min={0} max={1} step={0.005} def={0.5} onChange={(v) => st.update({ apply: { ...doc.apply, offsetX: v } })} fmt={(v) => Math.round(v * 100) + '%'} />
        <Slider label="Position Y" value={doc.apply.offsetY ?? 0.5} min={0} max={1} step={0.005} def={0.5} onChange={(v) => st.update({ apply: { ...doc.apply, offsetY: v } })} fmt={(v) => Math.round(v * 100) + '%'} />
        <Btn active={st.tool === 'place'} onClick={() => st.set({ tool: 'place' })}><Move size={13} />Platzieren (P) – ins Bild klicken/ziehen</Btn>
        <Slider label="Struktur/Schattierung erhalten" value={doc.apply.shading} min={0} max={1.5} step={0.01} def={1} onChange={(v) => st.update({ apply: { ...doc.apply, shading: v } })} fmt={(v) => Math.round(v * 100) + '%'} />
        <Segmented value={doc.apply.groups.length ? 'sel' : 'all'} onChange={(v) => st.update({ apply: { ...doc.apply, groups: v === 'all' ? [] : st.selected } })}
          options={[{ id: 'all', label: 'Alle Gruppen' }, { id: 'sel', label: 'Ausgewählte Gruppen' }]} />
        {doc.apply.groups.length > 0 && <div className="text-[11.5px] text-ink-400">{doc.apply.groups.length} Gruppe(n): {doc.groups.filter((g) => doc.apply.groups.includes(g.id)).map((g) => g.name).join(', ')}
          <button className="ml-1 text-accent hover:underline" onClick={() => st.update({ apply: { ...doc.apply, groups: st.selected } })}>Auswahl übernehmen</button></div>}
      </Section>

      <Section title="Bereich begrenzen" icon={<Brush size={13} />} defaultOpen={false}>
        <p className="text-[11.5px] text-ink-500">Tipp: Werkzeug „Teil wählen“ (W) – Klick auf ein UV-Teil wählt es komplett aus, Alt+Klick entfernt es.</p>
        <div className="flex gap-2">
          <Btn active={st.tool === 'island'} onClick={() => st.set({ tool: 'island' })}>Teil wählen (W)</Btn>
          <Btn active={st.tool === 'rect'} onClick={() => st.set({ tool: 'rect' })}>Rechteck (R)</Btn>
        </div>
        <Slider label="Trennschärfe „Teil wählen“" value={st.islandR} min={1} max={16} onChange={(v) => st.set({ islandR: v })} fmt={(v) => v + 'px'} />
        <Toggle label="Änderungen nur im Maskenbereich" value={doc.mask.enabled} onChange={(v) => st.update({ mask: { ...doc.mask, enabled: v } })} />
        <Toggle label="Maske umkehren" value={doc.mask.invert} onChange={(v) => st.update({ mask: { ...doc.mask, invert: v } })} />
        <div className="flex gap-2">
          <Btn active={st.tool === 'brush'} onClick={() => st.set({ tool: 'brush' })}><Brush size={13} />Malen</Btn>
          <Btn active={st.tool === 'erase'} onClick={() => st.set({ tool: 'erase' })}>Radieren</Btn>
          <Btn onClick={() => { st.commit(); st.set({ mask: null, dirty: st.dirty + 1 }); }}>Leeren</Btn>
        </div>
        <Slider label="Pinselgröße" value={st.brushSize} min={2} max={400} onChange={(v) => st.set({ brushSize: v })} fmt={(v) => v + 'px'} />
        <Btn className="w-full" disabled={!st.selected.length} onClick={maskFromSelected}>Maske aus ausgewählten Gruppen</Btn>
      </Section>

      <Section title="Bild" icon={<ImageUp size={13} />} defaultOpen={false}>
        <div className="flex gap-1.5 flex-wrap">
          <Btn onClick={() => importTexture(null, true)}><ImageUp size={13} />Ersetzen</Btn>
          <IconBtn title="90° links" onClick={() => rotateTexture(-1)}><RotateCcw size={15} /></IconBtn>
          <IconBtn title="90° rechts" onClick={() => rotateTexture(1)}><RotateCw size={15} /></IconBtn>
          <IconBtn title="Horizontal spiegeln" onClick={() => flipTexture(true)}><FlipHorizontal size={15} /></IconBtn>
          <IconBtn title="Vertikal spiegeln" onClick={() => flipTexture(false)}><FlipVertical size={15} /></IconBtn>
        </div>
        {st.tool === 'crop' ? (
          <div className="flex gap-2 items-center">
            <span className="text-[12px] text-ink-400 flex-1">{st.cropRect ? `${Math.round(st.cropRect.w)}×${Math.round(st.cropRect.h)} (Vorschau-px)` : 'Rahmen aufziehen …'}</span>
            <Btn variant="primary" disabled={!st.cropRect} onClick={applyCrop}><Check size={13} />Zuschneiden</Btn>
            <IconBtn title="Abbrechen" onClick={() => st.set({ tool: 'pan', cropRect: null })}><X size={15} /></IconBtn>
          </div>
        ) : <Btn onClick={() => st.set({ tool: 'crop' })}>Zuschneiden …</Btn>}
        <Slider label="Deckkraft / Transparenz" value={doc.opacity} min={0} max={1} step={0.01} def={1} onChange={(v) => st.update({ opacity: v })} fmt={(v) => Math.round(v * 100) + '%'} />
        <Toggle label="Original einblenden" value={doc.showOriginal} onChange={(v) => st.update({ showOriginal: v }, false)} />
        <Btn variant="danger" className="w-full" onClick={restorePristine}><Undo2 size={13} />Original wiederherstellen</Btn>
      </Section>
    </div>
  );
}
