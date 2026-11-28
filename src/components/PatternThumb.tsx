import { useEffect, useRef, useState } from 'react';
import type { PatternParams } from '../engine/types';
import { generate, imageRegistryVersion } from '../engine/patterns';
import { imgToCanvas } from '../lib/imgio';

// queue thumbnails so a big template grid doesn't block the UI in one go
const cache = new Map<string, HTMLCanvasElement>();
const queue: (() => void)[] = [];
let running = false;
function pump() {
  if (running) return;
  running = true;
  const step = () => {
    const job = queue.shift();
    if (!job) { running = false; return; }
    job();
    setTimeout(step, 0);
  };
  step();
}

export function PatternThumb({ params, size = 160, className, fluid }: { params: PatternParams; size?: number; className?: string; fluid?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [ver, setVer] = useState(0);
  useEffect(() => { const h = () => setVer((v) => v + 1); window.addEventListener('vpl-tplimg', h); return () => window.removeEventListener('vpl-tplimg', h); }, []);
  useEffect(() => {
    const key = JSON.stringify(params) + size + (params.style === 'image' ? '#' + imageRegistryVersion.v : '');
    let cancelled = false;
    const paint = (src: HTMLCanvasElement) => {
      const c = ref.current; if (!c || cancelled) return;
      c.width = size; c.height = size;
      c.getContext('2d')!.drawImage(src, 0, 0);
    };
    const hit = cache.get(key);
    if (hit) { paint(hit); return; }
    const job = () => {
      if (cancelled) return;
      const cv = imgToCanvas(generate(params, size)) as HTMLCanvasElement;
      if (cache.size > 300) cache.delete(cache.keys().next().value!);
      cache.set(key, cv);
      paint(cv);
    };
    const t = setTimeout(() => { queue.push(job); pump(); }, 60);
    return () => { cancelled = true; clearTimeout(t); };
  }, [params, size, ver]);
  return <canvas ref={ref} width={size} height={size} className={className} style={fluid ? { background: '#15171a', width: '100%', aspectRatio: '1' } : { width: size, height: size, background: '#15171a' }} />;
}
