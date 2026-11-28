// Uploaded template images: stored as PNG blobs in IndexedDB, decoded into the engine's image registry.
import { kvGet, kvSet } from './db';
import { imageRegistry, imageRegistryVersion, defaultParams } from '../engine/patterns';
import { loadAnyImage, fileToImg, imgToBlob, crop, resizeImg } from './imgio';
import { extractPalette, Img } from '../engine/segment';
import { uid } from '../engine/color';
import type { Template, PatternParams } from '../engine/types';

const MAX = 2048;
const bump = () => { imageRegistryVersion.v++; window.dispatchEvent(new CustomEvent('vpl-tplimg')); };

/** square, max 2048 px; non-square images are center-cropped */
function prepare(img: Img): Img {
  const s = Math.min(img.w, img.h);
  let sq = img.w === img.h ? img : crop(img, (img.w - s) / 2, (img.h - s) / 2, s, s);
  if (s > MAX) sq = resizeImg(sq, MAX, MAX);
  return sq;
}

export async function storeTemplateImage(img: Img): Promise<string> {
  const id = 'img-' + uid();
  const sq = prepare(img);
  await kvSet('tplimg:' + id, await imgToBlob(sq, 'png'));
  imageRegistry.set(id, sq);
  bump();
  return id;
}

export async function ensureTemplateImages(ids: (string | undefined)[]) {
  let added = false;
  for (const id of new Set(ids.filter(Boolean) as string[])) {
    if (imageRegistry.has(id)) continue;
    const b = await kvGet<Blob>('tplimg:' + id);
    if (!b) continue;
    imageRegistry.set(id, await fileToImg(b));
    added = true;
  }
  if (added) bump();
}

export const getTemplateImageBlob = (id: string) => kvGet<Blob>('tplimg:' + id);
export async function putTemplateImageBlob(id: string, b: Blob) {
  await kvSet('tplimg:' + id, b);
  imageRegistry.set(id, await fileToImg(b));
  bump();
}

export async function paramsFromImageFile(f: File, nColors = 5): Promise<PatternParams> {
  const { img } = await loadAnyImage(f);
  const id = await storeTemplateImage(img);
  const sq = imageRegistry.get(id)!;
  const small = resizeImg(sq, Math.min(sq.w, 512), Math.min(sq.h, 512));
  const pal = extractPalette(small, nColors);
  const hasAlpha = (() => { for (let i = 3; i < small.data.length; i += 4) if (small.data[i] < 250) return true; return false; })();
  return defaultParams({ style: 'image', imageId: id, imageColors: pal, colors: [...pal], size: Math.min(sq.w, MAX), tileable: !hasAlpha, grain: 0, contrast: 0 });
}

export async function templateFromImageFile(f: File): Promise<Template> {
  const params = await paramsFromImageFile(f);
  return { id: 'u-' + uid(), name: f.name.replace(/\.[^.]+$/, ''), category: 'Custom', params };
}

/** multi-file picker (works in the Electron renderer and the browser) */
export function pickImageFiles(multiple = true): Promise<File[]> {
  return new Promise((res) => {
    const i = document.createElement('input');
    i.type = 'file'; i.multiple = multiple; i.accept = '.png,.jpg,.jpeg,.webp,.bmp,.dds';
    i.onchange = () => res([...(i.files ?? [])]);
    i.click();
  });
}
