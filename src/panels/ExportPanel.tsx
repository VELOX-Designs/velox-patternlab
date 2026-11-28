import { useState } from 'react';
import { Download, FileImage, LayoutGrid, Loader2 } from 'lucide-react';
import { useStore } from '../store';
import { Btn, Section, Segmented, Slider, Toggle, NumInput, TextInput } from '../components/ui';
import { renderFull, getPattern } from '../lib/pipeline';
import { imgToBlob, Fmt, tileImg, resizeImg } from '../lib/imgio';
import { saveBlob } from '../lib/bridge';

type Target = 'texture' | 'pattern';
type Scale = '1' | '2' | '4' | 'custom';

export default function ExportPanel() {
  const st = useStore();
  const [target, setTarget] = useState<Target>(st.original ? 'texture' : 'pattern');
  const [fmt, setFmt] = useState<Fmt>('png');
  const [quality, setQuality] = useState(0.95);
  const [scale, setScale] = useState<Scale>('1');
  const [transparent, setTransparent] = useState(true);
  const [bg, setBg] = useState('#000000');
  const [cw, setCw] = useState(2048);
  const [ch, setCh] = useState(2048);
  const [tiles, setTiles] = useState(1);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const P = st.doc.pattern;
  const baseW = target === 'texture' ? st.original?.w ?? 0 : P.size * tiles;
  const baseH = target === 'texture' ? st.original?.h ?? 0 : P.size * tiles;
  const k = scale === 'custom' ? 0 : parseInt(scale);
  let outW = scale === 'custom' ? cw : baseW * k, outH = scale === 'custom' ? ch : baseH * k;
  if (scale === 'custom' && target === 'texture' && st.original) outH = Math.round((cw / st.original.w) * st.original.h);
  const tooBig = outW * outH > 16384 * 16384 || outW > 16384 || outH > 16384;
  const alpha = fmt !== 'jpeg' && transparent;
  const fileBase = (name || st.doc.name || 'velox-pattern').replace(/[\\/:*?"<>|]/g, '_') + (target === 'pattern' ? '_pattern' : '_texture');

  const run = async () => {
    setBusy(true);
    st.set({ busy: 'Export wird berechnet …' });
    await new Promise((r) => setTimeout(r, 40));
    try {
      let img;
      if (target === 'texture') img = await renderFull(1, outW, outH);
      else {
        // render the tile at output resolution per tile so it stays crisp, then repeat
        const perTile = Math.round((scale === 'custom' ? Math.min(outW, outH) / tiles : P.size * k));
        const tile = getPattern(P, Math.min(8192, perTile)).img;
        img = tileImg(tile, tile.w * tiles, tile.h * tiles);
        if (img.w !== outW || img.h !== outH) img = resizeImg(img, outW, outH);
      }
      const blob = await imgToBlob(img, fmt, quality, alpha ? undefined : bg);
      const ext = fmt === 'jpeg' ? 'jpg' : fmt;
      const path = await saveBlob(blob, `${fileBase}.${ext}`, ext, fmt.toUpperCase());
      if (path) st.notify(`Exportiert: ${img.w}×${img.h} ${ext.toUpperCase()}`);
    } catch (e) { st.notify('Export fehlgeschlagen: ' + (e as Error).message); }
    finally { setBusy(false); st.set({ busy: null }); }
  };

  return (
    <div>
      <Section title="Was exportieren">
        <Segmented value={target} onChange={(t) => { setTarget(t); st.setView({ mode: t === 'pattern' ? 'pattern' : 'edited' }); }} options={[
          { id: 'texture', label: <><FileImage size={13} />Bearbeitete Textur</> },
          { id: 'pattern', label: <><LayoutGrid size={13} />Pattern</> },
        ]} />
        {target === 'texture' && !st.original && <p className="text-[12px] text-amber-300/80">Keine Textur geladen – exportiere das Pattern oder importiere ein Bild.</p>}
        {target === 'pattern' && <Slider label="Kacheln pro Seite" value={tiles} min={1} max={8} onChange={setTiles} fmt={(v) => `${v}×${v}`} />}
      </Section>
      <Section title="Format">
        <Segmented value={fmt} onChange={setFmt} options={[{ id: 'png', label: 'PNG' }, { id: 'jpeg', label: 'JPG' }, { id: 'webp', label: 'WEBP' }]} />
        {fmt !== 'png' && <Slider label="Qualität" value={quality} min={0.5} max={1} step={0.01} onChange={setQuality} fmt={(v) => Math.round(v * 100) + '%'} />}
        {fmt !== 'jpeg' ? <Toggle label="Transparenter Hintergrund erhalten" value={transparent} onChange={setTransparent} /> : <p className="text-[11.5px] text-ink-500">JPG unterstützt keine Transparenz.</p>}
        {!alpha && <label className="flex items-center gap-2 text-[12px] text-ink-300">Hintergrund<input type="color" value={bg} onChange={(e) => setBg(e.target.value)} className="w-8 h-6" /></label>}
      </Section>
      <Section title="Auflösung">
        <Segmented value={scale} onChange={setScale} options={[{ id: '1', label: 'Original' }, { id: '2', label: '2×' }, { id: '4', label: '4×' }, { id: 'custom', label: 'Eigene' }]} />
        {scale === 'custom' && (
          <div className="flex gap-2 items-center">
            <NumInput value={cw} min={16} max={16384} onChange={setCw} />
            <span className="text-ink-500">×</span>
            {target === 'texture' ? <span className="w-full text-ink-400 tabular-nums">{outH}</span> : <NumInput value={ch} min={16} max={16384} onChange={setCh} />}
          </div>
        )}
        <div className="text-[12px] text-ink-300 flex justify-between"><span>Ausgabe</span><span className="tabular-nums text-ink-100">{outW} × {outH} px</span></div>
        {tooBig && <p className="text-[12px] text-red-300">Maximal 16384 px pro Seite.</p>}
      </Section>
      <Section title="Datei">
        <TextInput value={name} onChange={setName} placeholder={st.doc.name} className="w-full" />
        <Btn variant="primary" className="w-full h-10 text-[13px]" disabled={busy || tooBig || (target === 'texture' && !st.original)} onClick={run}>
          {busy ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}Exportieren
        </Btn>
        <p className="text-[11.5px] text-ink-500">Die Textur wird in voller Auflösung neu berechnet – nicht aus der Vorschau.</p>
      </Section>
    </div>
  );
}
