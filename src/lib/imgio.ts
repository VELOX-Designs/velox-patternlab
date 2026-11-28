import type { Img } from '../engine/segment';
import { isDds, readDds } from './dds';

/** Load PNG/JPG/WEBP/BMP or DDS. format = 'PNG' | 'DDS DXT5' | ... */
export async function loadAnyImage(file: Blob): Promise<{ img: Img; format: string }> {
  const buf = await file.arrayBuffer();
  if (isDds(buf)) { const r = readDds(buf); return { img: r.img, format: 'DDS ' + r.info.format }; }
  const img = await fileToImg(new Blob([buf]));
  const t = (file as File).name?.split('.').pop()?.toUpperCase() ?? 'BILD';
  return { img, format: t === 'JPEG' ? 'JPG' : t };
}

export async function fileToImg(file: Blob): Promise<Img> {
  const bmp = await createImageBitmap(file, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' } as ImageBitmapOptions);
  const c = new OffscreenCanvas(bmp.width, bmp.height);
  const g = c.getContext('2d')!;
  g.drawImage(bmp, 0, 0);
  const id = g.getImageData(0, 0, bmp.width, bmp.height);
  bmp.close();
  return { w: id.width, h: id.height, data: id.data };
}

export function imgToCanvas(img: Img, c?: HTMLCanvasElement | OffscreenCanvas): HTMLCanvasElement | OffscreenCanvas {
  const cv = c ?? document.createElement('canvas');
  if (cv.width !== img.w) cv.width = img.w;
  if (cv.height !== img.h) cv.height = img.h;
  const g = cv.getContext('2d') as CanvasRenderingContext2D;
  g.putImageData(new ImageData(new Uint8ClampedArray(img.data), img.w, img.h), 0, 0);
  return cv;
}

export function resizeImg(img: Img, w: number, h: number): Img {
  w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
  if (w === img.w && h === img.h) return img;
  const src = imgToCanvas(img, new OffscreenCanvas(img.w, img.h));
  // step down for quality on big reductions
  let cur: OffscreenCanvas | HTMLCanvasElement = src;
  let cw = img.w, ch = img.h;
  while (cw / 2 > w && ch / 2 > h) {
    const nc = new OffscreenCanvas(Math.round(cw / 2), Math.round(ch / 2));
    const g = nc.getContext('2d')!; g.imageSmoothingQuality = 'high';
    g.drawImage(cur as CanvasImageSource, 0, 0, nc.width, nc.height);
    cur = nc; cw = nc.width; ch = nc.height;
  }
  const out = new OffscreenCanvas(w, h);
  const g = out.getContext('2d')!;
  g.imageSmoothingQuality = 'high';
  g.drawImage(cur as CanvasImageSource, 0, 0, w, h);
  const id = g.getImageData(0, 0, w, h);
  return { w, h, data: id.data };
}

export function fitSize(w: number, h: number, max: number) {
  const k = Math.min(1, max / Math.max(w, h));
  return [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))] as const;
}

export function rotate90(img: Img, dir: 1 | -1): Img {
  const { w, h, data } = img;
  const out = new Uint8ClampedArray(data.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const nx = dir === 1 ? h - 1 - y : y, ny = dir === 1 ? x : w - 1 - x;
    const s = (y * w + x) * 4, d = (ny * h + nx) * 4;
    out[d] = data[s]; out[d + 1] = data[s + 1]; out[d + 2] = data[s + 2]; out[d + 3] = data[s + 3];
  }
  return { w: h, h: w, data: out };
}

export function flip(img: Img, horizontal: boolean): Img {
  const { w, h, data } = img;
  const out = new Uint8ClampedArray(data.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const sx = horizontal ? w - 1 - x : x, sy = horizontal ? y : h - 1 - y;
    const s = (sy * w + sx) * 4, d = (y * w + x) * 4;
    out[d] = data[s]; out[d + 1] = data[s + 1]; out[d + 2] = data[s + 2]; out[d + 3] = data[s + 3];
  }
  return { w, h, data: out };
}

export function crop(img: Img, x: number, y: number, w: number, h: number): Img {
  x = Math.max(0, Math.round(x)); y = Math.max(0, Math.round(y));
  w = Math.min(img.w - x, Math.round(w)); h = Math.min(img.h - y, Math.round(h));
  const out = new Uint8ClampedArray(w * h * 4);
  for (let r = 0; r < h; r++) out.set(img.data.subarray(((y + r) * img.w + x) * 4, ((y + r) * img.w + x + w) * 4), r * w * 4);
  return { w, h, data: out };
}

export type Fmt = 'png' | 'jpeg' | 'webp';

export async function imgToBlob(img: Img, fmt: Fmt, quality = 0.95, bg?: string): Promise<Blob> {
  const c = new OffscreenCanvas(img.w, img.h);
  const g = c.getContext('2d')!;
  if (bg || fmt === 'jpeg') { g.fillStyle = bg || '#000000'; g.fillRect(0, 0, img.w, img.h); }
  const tmp = imgToCanvas(img, new OffscreenCanvas(img.w, img.h));
  g.drawImage(tmp as CanvasImageSource, 0, 0);
  return c.convertToBlob({ type: 'image/' + fmt, quality });
}

export async function blobToDataUrl(b: Blob): Promise<string> {
  return new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result as string); r.readAsDataURL(b); });
}
export async function dataUrlToBlob(u: string): Promise<Blob> { return (await fetch(u)).blob(); }

export function thumbDataUrl(img: Img, max = 220): string {
  const [w, h] = fitSize(img.w, img.h, max);
  const r = resizeImg(img, w, h);
  const c = imgToCanvas(r) as HTMLCanvasElement;
  return c.toDataURL('image/webp', 0.8);
}

/** tile an image to a larger canvas (for pattern exports at custom size) */
export function tileImg(img: Img, w: number, h: number): Img {
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    const sy = y % img.h;
    for (let x = 0; x < w; x++) {
      const s = (sy * img.w + (x % img.w)) * 4, d = (y * w + x) * 4;
      out[d] = img.data[s]; out[d + 1] = img.data[s + 1]; out[d + 2] = img.data[s + 2]; out[d + 3] = img.data[s + 3];
    }
  }
  return { w, h, data: out };
}
