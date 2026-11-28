// Electron bridge with browser fallbacks (app also runs as plain web page in dev).
export interface UpdateState { state: string; version?: string; percent?: number; message?: string }
interface VeloxApi {
  version: () => Promise<string>;
  saveFile: (name: string, data: ArrayBuffer, filters: { name: string; extensions: string[] }[]) => Promise<string | null>;
  openFile: (filters: { name: string; extensions: string[] }[]) => Promise<{ name: string; data: ArrayBuffer } | null>;
  onUpdate: (cb: (s: UpdateState) => void) => void;
  checkUpdate: () => Promise<{ state: string }>;
  installUpdate: () => void;
  openUrl: (u: string) => void;
  onOpenPath?: (cb: (f: { name: string; data: ArrayBuffer }) => void) => void;
}
declare global { interface Window { velox?: VeloxApi } }

export const isElectron = () => !!window.velox;

export async function saveBlob(blob: Blob, name: string, ext: string, label: string): Promise<string | null> {
  if (window.velox) return window.velox.saveFile(name, await blob.arrayBuffer(), [{ name: label, extensions: [ext] }]);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return name;
}

export async function openFile(exts: string[], label: string): Promise<File | null> {
  if (window.velox) {
    const r = await window.velox.openFile([{ name: label, extensions: exts }]);
    return r ? new File([r.data], r.name) : null;
  }
  return new Promise((res) => {
    const i = document.createElement('input');
    i.type = 'file'; i.accept = exts.map((e) => '.' + e).join(',');
    i.onchange = () => res(i.files?.[0] ?? null);
    i.click();
  });
}
