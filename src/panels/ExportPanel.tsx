import { useState } from 'react';
import { Download, FileImage, LayoutGrid, Loader2 } from 'lucide-react';
import { useStore } from '../store';
import { Btn, Section, Segmented, Slider, Toggle, NumInput, TextInput } from '../components/ui';
import { renderFull, getPattern } from '../lib/pipeline';
import { imgToBlob, Fmt, tileImg, resizeImg } from '../lib/imgio';
import { saveBlob } from '../lib/bridge';
import { writeDds, DdsFormat } from '../lib/dds';
import type { Img } from '../engine/segment';
import { addVersion } from '../lib/tabs';

type Target = 'texture' | 'pattern';
type Scale = '1' | '2' | '4' | 'custom';
type OutFmt = Fmt | 'dds';

function flatten(d: Uint8ClampedArray, bg: string): Uint8ClampedArray {
  const r = parseInt(bg.slice(1, 3), 16), g = parseInt(bg.slice(3, 5), 16), b = parseInt(bg.slice(5, 7), 16);
  const o = new Uint8ClampedArray(d.length);
  for (let i = 0; i < d.length; i += 4) { const a = d[i + 3] / 255; o[i] = d[i] * a + r * (1 - a); o[i + 1] = d[i + 1] * a + g * (1 - a); o[i + 2] = d[i + 2] * a + b * (1 - a); o[i + 3] = 255; }
  return o;
}

const safe = (s: string) => s.replace(/[\\/:*?"<>|]/g, '_');

export default function ExportPanel() {
  const st = useStore();
  const srcDds = st.source?.format.startsWith('DDS') ? st.source.format.slice(4) : null;
  const srcBase = st.source ? st.source.name.replace(/\.[^.]+$/, '') : '';
  const [target, setTarget] = useState<Target>(st.original ? 'texture' : 'pattern');
  const [fmt, setFmt] = useState<OutFmt>(srcDds ? 'dds' : 'png');
  const [ddsFmt, setDdsFmt] = useState<DdsFormat>(srcDds === 'DXT1' ? 'DXT1' : srcDds && /RGB|BGRA/.test(srcDds) ? 'RGBA' : 'DXT5');
  const [mips, setMips] = useState(true);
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
  let outW = scale === 'custom' ? cw : baseW * k;
  let outH = scale === 'custom' ? ch : baseH * k;
  if (scale === 'custom' && target === 'texture' && st.original) outH = Math.round((cw / st.original.w) * st.original.h);
  const tooBig = outW > 16384 || outH > 16384;
  const alpha = fmt !== 'jpeg' && transparent;
  const defaultName = target === 'texture' ? (srcBase || st.doc.name + '_texture') : (st.doc.name || 'velox') + '_pattern';
  const fileBase = safe(name || defaultName);
  const dds4 = fmt === 'dds' && ddsFmt !== 'RGBA' && (outW % 4 !== 0 || outH % 4 !== 0);

  const run = async () => {
    setBusy(true);
    st.set({ busy: 'Export wird berechnet …' });
    await new Promise((r) => setTimeout(r, 40));
    try {
      let img: Img;
      if (target === 'texture') img = await renderFull(1, outW, outH);
      else {
        const perTile = Math.round(scale === 'custom' ? Math.min(outW, outH) / tiles : P.size * k);
        const tile = getPattern(P, Math.min(8192, perTile)).img;
        img = tileImg(tile, tile.w * tiles, tile.h * tiles);
        if (img.w !== outW || img.h !== outH) img = resizeImg(img, outW, outH);
      }
      let blob: Blob;
      if (fmt === 'dds') {
        if (!alpha) img = { ...img, data: flatten(img.data, bg) };
        st.set({ busy: 'DDS wird komprimiert …' });
        await new Promise((r) => setTimeout(r, 20));
        blob = writeDds(img, ddsFmt, mips);
      } else blob = await imgToBlob(img, fmt, quality, alpha ? undefined : bg);
      const ext = fmt === 'jpeg' ? 'jpg' : fmt;
      const path = await saveBlob(blob, `${fileBase}.${ext}`, ext, fmt === 'dds' ? 'DDS Textur' : ext.toUpperCase());
      if (path && target === 'texture') addVersion('Export ' + new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }));
      if (path) st.notify(`Exportiert: ${img.w}×${img.h} ${fmt === 'dds' ? 'DDS ' + ddsFmt : ext.toUpperCase()}`);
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
        {target === 'texture' && st.source && <p className="text-[11.5px] text-ink-500">Quelle: {st.source.name} ({st.source.format})</p>}
        {target === 'pattern' && <Slider label="Kacheln pro Seite" value={tiles} min={1} max={8} onChange={setTiles} fmt={(v) => `${v}×${v}`} />}
      </Section>
      <Section title="Format">
        <Segmented value={fmt} onChange={setFmt} options={[{ id: 'png', label: 'PNG' }, { id: 'jpeg', label: 'JPG' }, { id: 'webp', label: 'WEBP' }, { id: 'dds', label: 'DDS' }]} />
        {fmt === 'dds' && <>
          <Segmented small value={ddsFmt} onChange={setDdsFmt} options={[{ id: 'DXT5', label: 'DXT5 / BC3' }, { id: 'DXT1', label: 'DXT1 / BC1' }, { id: 'RGBA', label: 'RGBA 32' }]} />
          <Toggle label="Mipmaps erzeugen" value={mips} onChange={setMips} />
          {srcDds && <p className="text-[11.5px] text-ink-500">Original-Textur war DDS {srcDds}.</p>}
        </>}
        {(fmt === 'jpeg' || fmt === 'webp') && <Slider label="Qualität" value={quality} min={0.5} max={1} step={0.01} onChange={setQuality} fmt={(v) => Math.round(v * 100) + '%'} />}
        {fmt !== 'jpeg' ? <Toggle label="Transparenz erhalten" value={transparent} onChange={setTransparent} /> : <p className="text-[11.5px] text-ink-500">JPG unterstützt keine Transparenz.</p>}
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
        {dds4 && <p className="text-[12px] text-amber-300/80">DXT-Texturen sollten durch 4 teilbare Seiten haben.</p>}
      </Section>
      <Section title="Datei">
        <TextInput value={name} onChange={setName} placeholder={defaultName} className="w-full" />
        <Btn variant="primary" className="w-full h-10 text-[13px]" disabled={busy || tooBig || (target === 'texture' && !st.original)} onClick={run}>
          {busy ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}Exportieren
        </Btn>
        <p className="text-[11.5px] text-ink-500">Die Textur wird in voller Auflösung neu berechnet – nicht aus der Vorschau.</p>
      </Section>
    </div>
  );
}
