import { ReactNode, useEffect, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { hexToRgb, isHex, rgbToHex, rgbToHsl, hslToRgb } from '../engine/color';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

export function Btn({ children, onClick, variant = 'default', className, title, disabled, active }: {
  children: ReactNode; onClick?: () => void; variant?: 'default' | 'primary' | 'ghost' | 'danger'; className?: string; title?: string; disabled?: boolean; active?: boolean;
}) {
  return (
    <button
      title={title} disabled={disabled} onClick={onClick}
      className={cx(
        'inline-flex items-center justify-center gap-1.5 rounded-md px-2.5 h-8 text-[12.5px] font-medium transition-colors disabled:opacity-40 disabled:pointer-events-none whitespace-nowrap',
        variant === 'primary' && 'bg-accent text-ink-950 hover:brightness-110',
        variant === 'default' && 'bg-ink-750 hover:bg-ink-700 text-ink-100 border border-ink-700',
        variant === 'ghost' && 'hover:bg-ink-750 text-ink-200',
        variant === 'danger' && 'bg-red-500/10 text-red-300 hover:bg-red-500/20 border border-red-500/20',
        active && 'bg-accent/15 text-accent border-accent/40',
        className,
      )}
    >{children}</button>
  );
}

export function IconBtn({ children, onClick, title, active, disabled, className }: { children: ReactNode; onClick?: () => void; title: string; active?: boolean; disabled?: boolean; className?: string }) {
  return (
    <button title={title} disabled={disabled} onClick={onClick}
      className={cx('w-8 h-8 inline-flex items-center justify-center rounded-md transition-colors disabled:opacity-30',
        active ? 'bg-accent/15 text-accent' : 'text-ink-300 hover:text-ink-100 hover:bg-ink-750', className)}>
      {children}
    </button>
  );
}

export function Section({ title, children, defaultOpen = true, right, icon }: { title: string; children: ReactNode; defaultOpen?: boolean; right?: ReactNode; icon?: ReactNode }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-b border-ink-750">
      <div className="flex items-center h-10 px-4 cursor-pointer hover:bg-ink-800/60" onClick={() => setOpen(!open)}>
        {icon && <span className="mr-2 text-ink-400">{icon}</span>}
        <span className="text-[11px] font-semibold tracking-wider uppercase text-ink-300 flex-1">{title}</span>
        <span onClick={(e) => e.stopPropagation()}>{right}</span>
        <ChevronDown size={14} className={cx('ml-2 text-ink-400 transition-transform', !open && '-rotate-90')} />
      </div>
      {open && <div className="px-4 pb-4 space-y-3 fadein">{children}</div>}
    </div>
  );
}

export function Slider({ label, value, min, max, step = 1, onChange, fmt, onReset, def }: {
  label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void; fmt?: (v: number) => string; onReset?: () => void; def?: number;
}) {
  const p = ((value - min) / (max - min)) * 100;
  return (
    <div onDoubleClick={() => (def !== undefined ? onChange(def) : onReset?.())} title="Doppelklick = zurücksetzen">
      <div className="flex justify-between text-[12px] mb-0.5">
        <span className="text-ink-300">{label}</span>
        <span className="text-ink-200 tabular-nums">{fmt ? fmt(value) : Math.round(value * 100) / 100}</span>
      </div>
      <input type="range" min={min} max={max} step={step} value={value} style={{ ['--p' as string]: p + '%' }}
        onChange={(e) => onChange(parseFloat(e.target.value))} />
    </div>
  );
}

export function Toggle({ label, value, onChange, hint }: { label: string; value: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <label className="flex items-center gap-2.5 cursor-pointer text-[12.5px] text-ink-200" title={hint}>
      <span onClick={() => onChange(!value)} className={cx('w-8 h-[18px] rounded-full relative transition-colors shrink-0', value ? 'bg-accent' : 'bg-ink-600')}>
        <span className={cx('absolute top-[2px] w-[14px] h-[14px] rounded-full bg-white shadow transition-all', value ? 'left-[16px]' : 'left-[2px]')} />
      </span>
      <span onClick={() => onChange(!value)} className="flex-1">{label}</span>
    </label>
  );
}

export function Segmented<T extends string>({ value, options, onChange, small }: { value: T; options: { id: T; label: ReactNode; title?: string }[]; onChange: (v: T) => void; small?: boolean }) {
  return (
    <div className="flex bg-ink-850 border border-ink-750 rounded-md p-0.5 gap-0.5">
      {options.map((o) => (
        <button key={o.id} title={o.title} onClick={() => onChange(o.id)}
          className={cx('flex-1 rounded px-2 transition-colors inline-flex items-center justify-center gap-1', small ? 'h-6 text-[11.5px]' : 'h-7 text-[12px]',
            value === o.id ? 'bg-ink-700 text-ink-100 shadow' : 'text-ink-400 hover:text-ink-200')}>{o.label}</button>
      ))}
    </div>
  );
}

export function Select<T extends string>({ value, options, onChange, className }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void; className?: string }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value as T)}
      className={cx('h-8 bg-ink-800 border border-ink-700 rounded-md px-2 text-[12.5px] text-ink-100 outline-none focus:border-accent', className)}>
      {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
    </select>
  );
}

export function TextInput({ value, onChange, className, placeholder, onEnter }: { value: string; onChange: (v: string) => void; className?: string; placeholder?: string; onEnter?: () => void }) {
  return <input value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && onEnter?.()}
    className={cx('h-8 bg-ink-800 border border-ink-700 rounded-md px-2 text-[12.5px] text-ink-100 outline-none focus:border-accent min-w-0', className)} />;
}

export function NumInput({ value, onChange, min, max, className }: { value: number; onChange: (v: number) => void; min?: number; max?: number; className?: string }) {
  const [t, setT] = useState(String(value));
  useEffect(() => setT(String(value)), [value]);
  const commit = () => { let v = parseFloat(t); if (Number.isNaN(v)) v = value; if (min !== undefined) v = Math.max(min, v); if (max !== undefined) v = Math.min(max, v); onChange(v); setT(String(v)); };
  return <input value={t} onChange={(e) => setT(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && commit()}
    className={cx('h-8 bg-ink-800 border border-ink-700 rounded-md px-2 text-[12.5px] text-ink-100 outline-none focus:border-accent w-full tabular-nums', className)} />;
}

/** Full color editor: picker + HEX + RGB + HSL */
export function ColorEditor({ value, onChange }: { value: string; onChange: (hex: string) => void }) {
  const [hex, setHex] = useState(value);
  useEffect(() => setHex(value), [value]);
  const [r, g, b] = hexToRgb(value);
  const [h, s, l] = rgbToHsl(r, g, b);
  const setRgb = (i: number, v: number) => { const c = [r, g, b]; c[i] = Math.max(0, Math.min(255, v)); onChange(rgbToHex(c[0], c[1], c[2])); };
  const setHsl = (hh: number, ss: number, ll: number) => { const c = hslToRgb(hh, ss, ll); onChange(rgbToHex(c[0], c[1], c[2])); };
  return (
    <div className="space-y-2.5">
      <div className="flex gap-2">
        <input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="w-10 h-8 shrink-0" />
        <input value={hex} onChange={(e) => { setHex(e.target.value); if (isHex(e.target.value)) onChange(rgbToHex(...hexToRgb(e.target.value))); }}
          className="h-8 flex-1 bg-ink-800 border border-ink-700 rounded-md px-2 font-mono text-[12.5px] uppercase outline-none focus:border-accent min-w-0" />
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        {(['R', 'G', 'B'] as const).map((k, i) => (
          <label key={k} className="flex items-center gap-1 text-[11px] text-ink-400">{k}
            <NumInput value={[r, g, b][i]} min={0} max={255} onChange={(v) => setRgb(i, v)} className="h-7" />
          </label>
        ))}
      </div>
      <Slider label="Farbton (H)" value={Math.round(h)} min={0} max={360} onChange={(v) => setHsl(v, s, l)} fmt={(v) => v + '°'} />
      <Slider label="Sättigung (S)" value={Math.round(s)} min={0} max={100} onChange={(v) => setHsl(h, v, l)} fmt={(v) => v + '%'} />
      <Slider label="Helligkeit (L)" value={Math.round(l)} min={0} max={100} onChange={(v) => setHsl(h, s, v)} fmt={(v) => v + '%'} />
    </div>
  );
}

export function Swatch({ color, size = 22, onClick, active, title, className }: { color: string; size?: number; onClick?: () => void; active?: boolean; title?: string; className?: string }) {
  return <button title={title ?? color} onClick={onClick} style={{ background: color, width: size, height: size }}
    className={cx('rounded-md border shrink-0 transition-transform', active ? 'border-white ring-2 ring-accent' : 'border-white/10 hover:scale-110', className)} />;
}

export function Empty({ icon, title, text, children }: { icon: ReactNode; title: string; text?: string; children?: ReactNode }) {
  return (
    <div className="h-full flex flex-col items-center justify-center text-center p-8">
      <div className="w-14 h-14 rounded-2xl bg-ink-800 border border-ink-700 flex items-center justify-center text-accent mb-4">{icon}</div>
      <div className="text-[15px] font-semibold text-ink-100">{title}</div>
      {text && <div className="text-ink-400 mt-1 max-w-sm">{text}</div>}
      {children && <div className="mt-5 flex gap-2">{children}</div>}
    </div>
  );
}
