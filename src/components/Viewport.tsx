import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Move, SquareDashed, MousePointerClick, Hand, Pipette, Brush, Eraser, Crop, Grid3x3, LayoutGrid, Maximize, ZoomIn, ZoomOut, Columns2, SplitSquareHorizontal, Image as ImageIcon, Sparkles, Eye } from 'lucide-react';
import { useStore, ViewMode, Tool } from '../store';
import { useEditedProxy, usePatternPreview, getLabels } from '../lib/pipeline';
import { imgToCanvas } from '../lib/imgio';
import type { Img } from '../engine/segment';
import { pickGroup } from '../engine/segment';
import { toggleIsland, maskRect } from '../lib/actions';
import { IconBtn, Segmented, cx } from './ui';

const GAP = 24;

function toCanvas(img: Img | null) {
  if (!img) return null;
  return imgToCanvas(img) as HTMLCanvasElement;
}

function maskOverlay(mask: Uint8Array, w: number, h: number, color: string) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d')!;
  const id = g.createImageData(w, h);
  const r = parseInt(color.slice(1, 3), 16), gg = parseInt(color.slice(3, 5), 16), b = parseInt(color.slice(5, 7), 16);
  for (let i = 0; i < mask.length; i++) if (mask[i]) { const o = i * 4; id.data[o] = r; id.data[o + 1] = gg; id.data[o + 2] = b; id.data[o + 3] = mask[i] * 0.45; }
  g.putImageData(id, 0, 0);
  return c;
}

export default function Viewport({ source }: { source: 'texture' | 'pattern' }) {
  const wrap = useRef<HTMLDivElement>(null);
  const cvs = useRef<HTMLCanvasElement>(null);
  const view = useStore((s) => s.view);
  const setView = useStore((s) => s.setView);
  const tool = useStore((s) => s.tool);
  const proxy = useStore((s) => s.proxy);
  const mask = useStore((s) => s.mask);
  const doc = useStore((s) => s.doc);
  const accent = useStore((s) => s.accent);
  const brushSize = useStore((s) => s.brushSize);
  const cropRect = useStore((s) => s.cropRect);
  const edited = useEditedProxy();
  const pattern = usePatternPreview(source === 'pattern' ? 768 : 512);

  const mode: ViewMode = source === 'pattern' ? 'pattern' : view.mode;
  const origC = useMemo(() => toCanvas(proxy), [proxy]);
  const editC = useMemo(() => toCanvas(edited), [edited]);
  const patC = useMemo(() => toCanvas(pattern), [pattern]);
  const overlay = useRef<HTMLCanvasElement | null>(null);
  const solo = useStore((s) => s.solo);
  const li = useStore((s) => s.li);
  const soloC = useMemo(() => {
    if (!solo || !li || !proxy) return null;
    const gi = doc.groups.findIndex((g) => g.id === solo);
    if (gi < 0) return null;
    const lb = getLabels(li, doc.groups, doc.softEdges);
    const c = document.createElement('canvas'); c.width = proxy.w; c.height = proxy.h;
    const g = c.getContext('2d')!; const id = g.createImageData(proxy.w, proxy.h);
    for (let i = 0; i < lb.l1.length; i++) {
      const wIn = lb.l1[i] === gi ? lb.w[i] / 255 : lb.l2[i] === gi ? 1 - lb.w[i] / 255 : 0;
      id.data[i * 4 + 3] = Math.round((1 - wIn) * 215);
    }
    g.putImageData(id, 0, 0);
    return c;
  }, [solo, li, proxy, doc.groups, doc.softEdges]);
  const showMask = source === 'texture' && (tool === 'brush' || tool === 'erase' || tool === 'island' || tool === 'rect');
  useEffect(() => { overlay.current = mask && proxy ? maskOverlay(mask, proxy.w, proxy.h, accent) : null; draw(); }, [mask, proxy, accent]); // eslint-disable-line

  const T = useRef({ z: 1, x: 0, y: 0 });
  const [zoomPct, setZoomPct] = useState(100);
  const space = useRef(false);
  const cursor = useRef<{ x: number; y: number } | null>(null);
  const drag = useRef<null | { kind: 'pan' | 'paint' | 'crop' | 'split' | 'rect' | 'place'; sx: number; sy: number; ox: number; oy: number; mask?: Uint8Array; erase?: boolean; ix?: number; iy?: number }>(null);

  const base = mode === 'pattern' ? patC : origC;
  const bw = base?.width ?? 0, bh = base?.height ?? 0;
  const contentW = view.tile ? bw * 3 : mode === 'beforeafter' ? bw * 2 + GAP : bw;
  const contentH = view.tile ? bh * 3 : bh;

  const draw = useCallback(() => {
    const c = cvs.current; if (!c) return;
    const g = c.getContext('2d')!;
    const dpr = window.devicePixelRatio || 1;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#0b0c0e'; g.fillRect(0, 0, c.width, c.height);
    if (!base) return;
    const { z, x, y } = T.current;
    g.setTransform(dpr * z, 0, 0, dpr * z, dpr * x, dpr * y);
    g.imageSmoothingEnabled = z < 2;
    g.imageSmoothingQuality = 'high';
    // checker
    const ck = document.createElement('canvas'); ck.width = ck.height = 16;
    const cg = ck.getContext('2d')!; cg.fillStyle = '#1b1d20'; cg.fillRect(0, 0, 16, 16); cg.fillStyle = '#25282c'; cg.fillRect(0, 0, 8, 8); cg.fillRect(8, 8, 8, 8);
    const pat = g.createPattern(ck, 'repeat')!;
    const drawOne = (ox: number, oy: number) => {
      g.fillStyle = pat;
      g.save(); g.translate(ox, oy); g.scale(1 / z, 1 / z); g.fillRect(0, 0, bw * z, bh * z); g.restore();
      if (mode === 'pattern') { g.drawImage(patC!, ox, oy); return; }
      const ed = editC ?? origC!;
      if (mode === 'original' || doc.showOriginal) { g.drawImage(origC!, ox, oy); return; }
      if (mode === 'split') {
        const sx = bw * view.split;
        g.drawImage(origC!, 0, 0, sx, bh, ox, oy, sx, bh);
        g.globalAlpha = doc.opacity; g.drawImage(ed, sx, 0, bw - sx, bh, ox + sx, oy, bw - sx, bh); g.globalAlpha = 1;
        return;
      }
      g.globalAlpha = doc.opacity; g.drawImage(ed, ox, oy); g.globalAlpha = 1;
    };
    if (view.tile) { for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) drawOne(i * bw, j * bh); }
    else if (mode === 'beforeafter') {
      g.fillStyle = pat; g.fillRect(0, 0, bw, bh);
      g.drawImage(origC!, 0, 0);
      const ed = editC ?? origC!;
      g.save(); g.translate(bw + GAP, 0); g.globalAlpha = doc.opacity; g.drawImage(ed, 0, 0); g.restore(); g.globalAlpha = 1;
      g.font = `${12 / z}px Segoe UI`; g.fillStyle = '#c6ccd3';
      g.fillText('VORHER', 0, -8 / z); g.fillText('NACHHER', bw + GAP, -8 / z);
    } else drawOne(0, 0);
    // overlays (single image only)
    const lw = 1 / z;
    if (view.tile) {
      g.strokeStyle = accent + '88'; g.lineWidth = lw; g.setLineDash([6 / z, 6 / z]);
      for (let i = 1; i < 3; i++) { g.beginPath(); g.moveTo(i * bw, 0); g.lineTo(i * bw, bh * 3); g.stroke(); g.beginPath(); g.moveTo(0, i * bh); g.lineTo(bw * 3, i * bh); g.stroke(); }
      g.setLineDash([]);
    }
    if (view.grid) {
      g.strokeStyle = '#ffffff22'; g.lineWidth = lw;
      const n = 8, W = view.tile ? bw * 3 : contentW, H = view.tile ? bh * 3 : bh;
      for (let i = 1; i < n * (view.tile ? 3 : 1); i++) { const gx = (i * bw) / n; if (gx > W) break; g.beginPath(); g.moveTo(gx, 0); g.lineTo(gx, H); g.stroke(); }
      for (let i = 1; i < n * (view.tile ? 3 : 1); i++) { const gy = (i * bh) / n; g.beginPath(); g.moveTo(0, gy); g.lineTo(W, gy); g.stroke(); }
    }
    if (!view.tile && mode !== 'pattern' && mode !== 'beforeafter') {
      if (showMask && overlay.current) g.drawImage(overlay.current, 0, 0);
      if (soloC && mode !== 'original') g.drawImage(soloC, 0, 0);
      if (mode === 'split') {
        const sx = bw * view.split;
        g.fillStyle = '#fff'; g.fillRect(sx - lw, 0, lw * 2, bh);
        g.beginPath(); g.arc(sx, bh / 2, 10 / z, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#111'; g.font = `${11 / z}px Segoe UI`; g.textAlign = 'center'; g.fillText('⇆', sx, bh / 2 + 4 / z); g.textAlign = 'left';
      }
      const cr = useStore.getState().cropRect;
      if (cr && (tool === 'crop' || tool === 'rect')) {
        g.fillStyle = '#000a';
        g.fillRect(0, 0, bw, cr.y); g.fillRect(0, cr.y + cr.h, bw, bh - cr.y - cr.h);
        g.fillRect(0, cr.y, cr.x, cr.h); g.fillRect(cr.x + cr.w, cr.y, bw - cr.x - cr.w, cr.h);
        g.strokeStyle = accent; g.lineWidth = 2 * lw; g.strokeRect(cr.x, cr.y, cr.w, cr.h);
      }
      const cu = cursor.current;
      if (cu && (tool === 'brush' || tool === 'erase')) {
        g.strokeStyle = '#fff'; g.lineWidth = lw; g.beginPath(); g.arc(cu.x, cu.y, brushSize / 2, 0, Math.PI * 2); g.stroke();
        g.strokeStyle = '#000'; g.beginPath(); g.arc(cu.x, cu.y, brushSize / 2 + lw, 0, Math.PI * 2); g.stroke();
      }
    }
  }, [base, bw, bh, mode, patC, editC, origC, view, doc.opacity, doc.showOriginal, showMask, accent, tool, brushSize, contentW, soloC]);

  const fit = useCallback(() => {
    const el = wrap.current; if (!el || !contentW) return;
    const W = el.clientWidth, H = el.clientHeight;
    const z = Math.min((W - 60) / contentW, (H - 80) / contentH, mode === 'pattern' && !view.tile ? 1.5 : 8);
    T.current = { z, x: (W - contentW * z) / 2, y: (H - contentH * z) / 2 + 14 };
    setZoomPct(Math.round(z * 100));
    draw();
  }, [contentW, contentH, draw, mode, view.tile]);

  // resize
  useEffect(() => {
    const el = wrap.current, c = cvs.current; if (!el || !c) return;
    const ro = new ResizeObserver(() => {
      const dpr = window.devicePixelRatio || 1;
      c.width = el.clientWidth * dpr; c.height = el.clientHeight * dpr;
      c.style.width = el.clientWidth + 'px'; c.style.height = el.clientHeight + 'px';
      draw();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [draw]);
  useEffect(() => { fit(); }, [view.fit, contentW, contentH, source]); // eslint-disable-line
  useEffect(() => { draw(); }, [draw, cropRect]);

  useEffect(() => {
    const kd = (e: KeyboardEvent) => { if (e.code === 'Space' && !(e.target as HTMLElement).matches('input,textarea')) { space.current = true; e.preventDefault(); } };
    const ku = (e: KeyboardEvent) => { if (e.code === 'Space') space.current = false; };
    window.addEventListener('keydown', kd); window.addEventListener('keyup', ku);
    return () => { window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); };
  }, []);

  const toImg = (e: { clientX: number; clientY: number }) => {
    const r = cvs.current!.getBoundingClientRect();
    const { z, x, y } = T.current;
    return { x: (e.clientX - r.left - x) / z, y: (e.clientY - r.top - y) / z, sx: e.clientX - r.left, sy: e.clientY - r.top };
  };

  const zoomAt = (factor: number, sx?: number, sy?: number) => {
    const el = wrap.current!;
    const px = sx ?? el.clientWidth / 2, py = sy ?? el.clientHeight / 2;
    const t = T.current;
    const nz = Math.max(0.03, Math.min(40, t.z * factor));
    T.current = { z: nz, x: px - ((px - t.x) / t.z) * nz, y: py - ((py - t.y) / t.z) * nz };
    setZoomPct(Math.round(nz * 100));
    draw();
  };

  const paint = (ix: number, iy: number, erase: boolean, m: Uint8Array) => {
    const p = useStore.getState().proxy!; const r = brushSize / 2;
    const ov = overlay.current?.getContext('2d');
    for (let y = Math.max(0, Math.floor(iy - r)); y < Math.min(p.h, Math.ceil(iy + r)); y++)
      for (let x = Math.max(0, Math.floor(ix - r)); x < Math.min(p.w, Math.ceil(ix + r)); x++)
        if ((x - ix) ** 2 + (y - iy) ** 2 <= r * r) m[y * p.w + x] = erase ? 0 : 255;
    if (ov) {
      ov.save(); ov.beginPath(); ov.arc(ix, iy, r, 0, Math.PI * 2);
      ov.globalCompositeOperation = 'destination-out'; ov.fill();
      if (!erase) { ov.globalCompositeOperation = 'source-over'; ov.fillStyle = accent + '73'; ov.fill(); }
      ov.restore();
    }
  };

  const onDown = (e: React.PointerEvent) => {
    (e.target as Element).setPointerCapture(e.pointerId);
    const p = toImg(e);
    const st = useStore.getState();
    const t = T.current;
    if (e.button === 1 || e.button === 2 || space.current || tool === 'pan' || source === 'pattern' || view.tile || mode === 'beforeafter') {
      if (mode === 'split' && !view.tile && Math.abs(p.x - bw * view.split) * t.z < 12 && e.button === 0) { drag.current = { kind: 'split', sx: p.sx, sy: p.sy, ox: 0, oy: 0 }; return; }
      drag.current = { kind: 'pan', sx: p.sx, sy: p.sy, ox: t.x, oy: t.y };
      return;
    }
    if (mode === 'split' && Math.abs(p.x - bw * view.split) * t.z < 12) { drag.current = { kind: 'split', sx: p.sx, sy: p.sy, ox: 0, oy: 0 }; return; }
    if (!st.proxy || !st.li) return;
    if (tool === 'pipette') {
      if (p.x < 0 || p.y < 0 || p.x >= st.proxy.w || p.y >= st.proxy.h) return;
      const groups = pickGroup(st.li, st.doc.groups, p.x, p.y, st.tolerance);
      st.setGroups(groups);
      st.set({ selected: [groups.find((g) => g.kind === 'pick')!.id] });
      st.notify('Farbgruppe per Pipette erstellt');
      return;
    }
    if (tool === 'place') {
      drag.current = { kind: 'place', sx: p.sx, sy: p.sy, ox: 0, oy: 0 };
      st.update({ apply: { ...st.doc.apply, enabled: true, offsetX: clampX(p.x) / bw, offsetY: clampY(p.y) / bh } });
      return;
    }
    if (tool === 'island') { toggleIsland(p.x, p.y, e.altKey || e.button === 2); return; }
    if (tool === 'brush' || tool === 'erase') {
      const m = st.mask ? new Uint8Array(st.mask) : new Uint8Array(st.proxy.w * st.proxy.h);
      if (!overlay.current) overlay.current = maskOverlay(m, st.proxy.w, st.proxy.h, accent);
      drag.current = { kind: 'paint', sx: p.sx, sy: p.sy, ox: 0, oy: 0, mask: m, erase: tool === 'erase' || e.altKey, ix: p.x, iy: p.y };
      paint(p.x, p.y, drag.current.erase!, m); draw();
      return;
    }
    if (tool === 'rect') {
      drag.current = { kind: 'rect', sx: p.sx, sy: p.sy, ox: clampX(p.x), oy: clampY(p.y), erase: e.altKey };
      st.set({ cropRect: { x: clampX(p.x), y: clampY(p.y), w: 0, h: 0 } });
      return;
    }
    if (tool === 'crop') {
      drag.current = { kind: 'crop', sx: p.sx, sy: p.sy, ox: clampX(p.x), oy: clampY(p.y) };
      st.set({ cropRect: { x: clampX(p.x), y: clampY(p.y), w: 0, h: 0 } });
    }
  };
  const clampX = (v: number) => Math.max(0, Math.min(bw, v));
  const clampY = (v: number) => Math.max(0, Math.min(bh, v));

  const onMove = (e: React.PointerEvent) => {
    const p = toImg(e);
    cursor.current = { x: p.x, y: p.y };
    const d = drag.current;
    if (!d) { if (tool === 'brush' || tool === 'erase') draw(); return; }
    if (d.kind === 'pan') { T.current = { ...T.current, x: d.ox + p.sx - d.sx, y: d.oy + p.sy - d.sy }; draw(); }
    else if (d.kind === 'split') setView({ split: Math.max(0, Math.min(1, p.x / bw)) });
    else if (d.kind === 'paint') {
      // interpolate stroke
      const dist = Math.hypot(p.x - d.ix!, p.y - d.iy!), step = Math.max(1, brushSize / 4);
      for (let s = step; s <= dist; s += step) paint(d.ix! + ((p.x - d.ix!) * s) / dist, d.iy! + ((p.y - d.iy!) * s) / dist, d.erase!, d.mask!);
      paint(p.x, p.y, d.erase!, d.mask!);
      d.ix = p.x; d.iy = p.y; draw();
    } else if (d.kind === 'place') {
      const st = useStore.getState();
      st.update({ apply: { ...st.doc.apply, offsetX: clampX(p.x) / bw, offsetY: clampY(p.y) / bh } });
    } else if (d.kind === 'crop' || d.kind === 'rect') {
      const x2 = clampX(p.x), y2 = clampY(p.y);
      useStore.getState().set({ cropRect: { x: Math.min(d.ox, x2), y: Math.min(d.oy, y2), w: Math.abs(x2 - d.ox), h: Math.abs(y2 - d.oy) } });
    }
  };
  const onUp = () => {
    const d = drag.current; drag.current = null;
    if (d?.kind === 'rect') { const r = useStore.getState().cropRect; if (r) maskRect(r, !!d.erase); return; }
    if (d?.kind === 'paint') {
      const st = useStore.getState();
      st.commit();
      st.set({ mask: d.mask!, dirty: st.dirty + 1 });
      if (!st.doc.mask.enabled) st.update({ mask: { ...st.doc.mask, enabled: true } }, false);
    }
  };
  const onWheel = (e: React.WheelEvent) => {
    const p = toImg(e);
    zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, p.sx, p.sy);
  };

  const setTool = (t: Tool) => useStore.getState().set({ tool: t, cropRect: t === 'crop' ? useStore.getState().cropRect : null });
  const cursorCss = (tool === 'pipette' || tool === 'island' || tool === 'rect' || tool === 'place') && source === 'texture' ? 'crosshair' : tool === 'brush' || tool === 'erase' ? 'none' : tool === 'crop' ? 'crosshair' : 'grab';

  return (
    <div ref={wrap} className="absolute inset-0 overflow-hidden" onContextMenu={(e) => e.preventDefault()}>
      <canvas ref={cvs} className="absolute inset-0" style={{ cursor: cursorCss }}
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerLeave={() => { cursor.current = null; draw(); }} onWheel={onWheel} />
      {/* toolbar */}
      <div className="absolute top-3 left-1/2 -translate-x-1/2 flex items-center gap-1 bg-ink-850/95 backdrop-blur border border-ink-700 rounded-lg px-1.5 py-1 shadow-xl">
        {source === 'texture' && <>
          <IconBtn title="Verschieben (H / Leertaste)" active={tool === 'pan'} onClick={() => setTool('pan')}><Hand size={16} /></IconBtn>
          <IconBtn title="Pipette – ähnliche Farben auswählen (I)" active={tool === 'pipette'} onClick={() => setTool('pipette')}><Pipette size={16} /></IconBtn>
          <IconBtn title="Teil wählen – Klick wählt ein ganzes UV-Teil, Alt+Klick entfernt (W)" active={tool === 'island'} onClick={() => setTool('island')}><MousePointerClick size={16} /></IconBtn>
          <IconBtn title="Muster/Bild platzieren – klicken oder ziehen (P)" active={tool === 'place'} onClick={() => setTool('place')}><Move size={16} /></IconBtn>
          <IconBtn title="Rechteck zur Auswahl hinzufügen, Alt = entfernen (R)" active={tool === 'rect'} onClick={() => setTool('rect')}><SquareDashed size={16} /></IconBtn>
          <IconBtn title="Bereich malen – Änderungen lokal begrenzen (B)" active={tool === 'brush'} onClick={() => setTool('brush')}><Brush size={16} /></IconBtn>
          <IconBtn title="Bereich radieren (E)" active={tool === 'erase'} onClick={() => setTool('erase')}><Eraser size={16} /></IconBtn>
          <IconBtn title="Zuschneiden (C)" active={tool === 'crop'} onClick={() => setTool('crop')}><Crop size={16} /></IconBtn>
          <div className="w-px h-5 bg-ink-700 mx-1" />
          <div className="w-[300px]">
            <Segmented small value={view.mode} onChange={(m) => setView({ mode: m })} options={[
              { id: 'edited', label: <><Sparkles size={12} />Edited</>, title: 'Bearbeitet' },
              { id: 'original', label: <><ImageIcon size={12} />Original</> },
              { id: 'split', label: <><SplitSquareHorizontal size={12} />Split</> },
              { id: 'beforeafter', label: <><Columns2 size={12} />V/N</>, title: 'Vorher / Nachher' },
              { id: 'pattern', label: <><LayoutGrid size={12} /></>, title: 'Pattern Preview' },
            ]} />
          </div>
          <div className="w-px h-5 bg-ink-700 mx-1" />
          <IconBtn title="Original halten (\)" active={doc.showOriginal} onClick={() => useStore.getState().update({ showOriginal: !doc.showOriginal }, false)}><Eye size={16} /></IconBtn>
        </>}
        <IconBtn title="Kachelmodus – nahtlos prüfen (T)" active={view.tile} onClick={() => setView({ tile: !view.tile })}><LayoutGrid size={16} /></IconBtn>
        <IconBtn title="Raster (G)" active={view.grid} onClick={() => setView({ grid: !view.grid })}><Grid3x3 size={16} /></IconBtn>
        <div className="w-px h-5 bg-ink-700 mx-1" />
        <IconBtn title="Verkleinern (-)" onClick={() => zoomAt(1 / 1.25)}><ZoomOut size={16} /></IconBtn>
        <button className="text-[11.5px] tabular-nums w-12 text-ink-300 hover:text-ink-100" title="100 %" onClick={() => { zoomAt(1 / T.current.z); }}>{zoomPct}%</button>
        <IconBtn title="Vergrößern (+)" onClick={() => zoomAt(1.25)}><ZoomIn size={16} /></IconBtn>
        <IconBtn title="Einpassen (F)" onClick={fit}><Maximize size={16} /></IconBtn>
      </div>
      {source === 'texture' && (tool === 'brush' || tool === 'erase') && (
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 bg-ink-850/95 border border-ink-700 rounded-lg px-3 py-1.5 text-[12px] text-ink-300 flex items-center gap-3">
          <span>Pinsel {brushSize}px</span><span className="text-ink-500">|</span><span>[ ] Größe · Alt = radieren · grüne Fläche = bearbeitbarer Bereich</span>
        </div>
      )}
      <div className={cx('absolute bottom-3 right-3 text-[11px] text-ink-400 bg-ink-900/80 rounded px-2 py-1', !base && 'hidden')}>
        {mode === 'pattern' ? `${doc.pattern.size}×${doc.pattern.size} Kachel` : `${useStore.getState().original?.w}×${useStore.getState().original?.h}px`}
      </div>
    </div>
  );
}
