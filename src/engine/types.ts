import type { Lab } from './color';

export interface ColorGroup {
  id: string;
  name: string;
  renamed?: boolean;
  kind: 'cluster' | 'pick';
  centroids: Lab[];
  pickLab?: Lab;
  tol?: number;
  mean: Lab;
  orig: string;
  share: number;
  target: string | null;
  enabled: boolean;
  brightness: number; // -100..100
  saturation: number; // -100..100
  contrast: number; // -100..100
  hue: number; // -180..180
  background?: boolean;
  /** same color as the background group, but inside the UV islands (not connected to the image border) */
  twinOf?: string;
}

export type PatternStyle =
  | 'camo' | 'woodland' | 'flecktarn' | 'digital' | 'pixel' | 'organic'
  | 'abstract' | 'geometric' | 'noise' | 'tiger' | 'brush' | 'spots' | 'image' | 'custom';

export interface PatternParams {
  style: PatternStyle;
  size: number;          // output tile px
  scale: number;         // feature scale 0.2..4
  detail: number;        // 0..1 octaves / edge detail
  density: number;       // 0..1 coverage of top layers
  shapeSize: 'small' | 'medium' | 'large' | 'mixed';
  randomness: number;    // 0..1 warp / jitter
  contrast: number;      // -1..1
  softness: number;      // 0..1 edge softness
  symmetry: 'none' | 'x' | 'y' | 'xy';
  tileable: boolean;
  seed: number;
  colors: string[];
  grain: number;         // 0..1 fabric grain
  pixelSize: number;     // digital cell size px
  imageId?: string;      // style 'image': uploaded template image
  imageColors?: string[]; // style 'image': colors found in the image (recolor source)
}

export interface Template {
  id: string;
  name: string;
  category: string;
  params: PatternParams;
  builtin?: boolean;
}

export interface Palette { id: string; name: string; colors: string[]; builtin?: boolean }

export interface MaskState { enabled: boolean; invert: boolean }

export interface ApplySettings {
  enabled: boolean;
  intensity: number;   // 0..1
  scale: number;       // pattern tile scale on texture
  offsetX: number; offsetY: number; // pattern centre, fraction of texture size
  tile: boolean;       // repeat pattern (false = place once, like a decal)
  rotation: number;    // degrees
  shading: number;     // how much texture light/dark detail is kept 0..1.5
  groups: string[];    // empty = all groups
}

export interface DocState {
  name: string;
  groups: ColorGroup[];
  groupCount: number;
  detail: boolean;
  softEdges: number;
  shade: number; // 0..1 ignore light/shadow when grouping
  pattern: PatternParams;
  apply: ApplySettings;
  mask: MaskState;
  opacity: number;
  showOriginal: boolean;
  rotation: number; // texture rotation applied (multiples of 90) — baked into image
}
