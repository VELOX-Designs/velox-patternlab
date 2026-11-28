// Built-in templates and palettes.
import { defaultParams } from './patterns';
import type { Palette, PatternParams, Template } from './types';

export const PALETTES: Palette[] = [
  { id: 'p-forest', name: 'Forest', colors: ['#2f3d1f', '#4a5e2a', '#6f7f3c', '#3d2f1f', '#141612'], builtin: true },
  { id: 'p-olive', name: 'Olive', colors: ['#3b3f22', '#5b6133', '#7d8048', '#a3a46b', '#22241a'], builtin: true },
  { id: 'p-earth', name: 'Earth', colors: ['#3c2a1a', '#6b4a2b', '#8f6b43', '#b59a6d', '#2a231b'], builtin: true },
  { id: 'p-desert', name: 'Desert', colors: ['#d8c59d', '#c2a676', '#a3845a', '#7c6346', '#e9dcc0'], builtin: true },
  { id: 'p-dark', name: 'Dark', colors: ['#0e0f10', '#1d2024', '#2c3036', '#3d4249', '#15171a'], builtin: true },
  { id: 'p-neutral', name: 'Neutral', colors: ['#e6e2da', '#bdb8ae', '#8f8a82', '#5f5b56', '#33312e'], builtin: true },
  { id: 'p-arctic', name: 'Arctic', colors: ['#f2f4f5', '#d5dbe0', '#a9b3bb', '#6f7a84', '#3a434b'], builtin: true },
  { id: 'p-urban', name: 'Urban', colors: ['#2b2d30', '#4a4e54', '#777c83', '#a9adb2', '#16171a'], builtin: true },
  { id: 'p-jungle', name: 'Jungle', colors: ['#1b2e14', '#2f4d1e', '#4f7a2c', '#7a9a3a', '#3a2a17'], builtin: true },
  { id: 'p-navy', name: 'Navy', colors: ['#0f1a2b', '#1f3350', '#3a5578', '#6a86a8', '#0a0f17'], builtin: true },
  { id: 'p-custom', name: 'Custom', colors: ['#7a8b4a', '#4b3a26', '#c9b98f', '#1b1c18'], builtin: true },
];

const T = (id: string, name: string, category: string, p: Partial<PatternParams>): Template =>
  ({ id: 't-' + id, name, category, builtin: true, params: defaultParams(p) });

export const CATEGORIES = ['Woodland', 'Forest', 'Desert', 'Arctic', 'Urban', 'Olive', 'Earth Tones', 'Digital', 'Abstract', 'Custom'];

export const TEMPLATES: Template[] = [
  // Woodland
  T('wood1', 'Classic Woodland', 'Woodland', { style: 'woodland', colors: ['#6e7442', '#4b5a2c', '#5b432b', '#1c1d18'], seed: 101, scale: 1.1, randomness: 0.6 }),
  T('wood2', 'Woodland Dense', 'Woodland', { style: 'woodland', colors: ['#5e6b38', '#3a4724', '#614a31', '#151612'], seed: 202, density: 0.8, scale: 1.4 }),
  T('wood3', 'Woodland Large', 'Woodland', { style: 'woodland', colors: ['#7a7d4c', '#4a5530', '#6b4f33', '#22211c'], seed: 303, shapeSize: 'large', randomness: 0.8 }),
  T('wood4', 'Woodland Brush', 'Woodland', { style: 'brush', colors: ['#6d7244', '#3f4a28', '#5c4630', '#1d1e19'], seed: 404 }),
  // Forest
  T('for1', 'Deep Forest', 'Forest', { style: 'camo', colors: ['#2f3d1f', '#4a5e2a', '#1e2914', '#3d2f1f', '#101209'], seed: 11, shapeSize: 'mixed', detail: 0.7 }),
  T('for2', 'Forest Flecktarn', 'Forest', { style: 'flecktarn', colors: ['#6a7344', '#4d5a33', '#2f3b22', '#5b4630', '#151610'], seed: 12 }),
  T('for3', 'Jungle Leaves', 'Forest', { style: 'organic', colors: ['#1b2e14', '#2f4d1e', '#4f7a2c', '#7a9a3a', '#3a2a17'], seed: 13, randomness: 0.9 }),
  T('for5', 'Spot Forest', 'Forest', { style: 'spots', colors: ['#8c8a74', '#7f8590', '#5f7a3c', '#5a4030', '#3c4a2a'], seed: 15, scale: 1.2, detail: 0.6, randomness: 0.5, softness: 0.02, grain: 0.25 }),
  T('for4', 'Forest Tiger', 'Forest', { style: 'tiger', colors: ['#56653a', '#2e3a20', '#4a3a26', '#111210'], seed: 14, density: 0.6 }),
  // Desert
  T('des1', 'Desert 3-Color', 'Desert', { style: 'camo', colors: ['#d4c29b', '#b39a6e', '#8a6f4d'], seed: 21, scale: 0.8, softness: 0.08 }),
  T('des2', 'Desert Flecktarn', 'Desert', { style: 'flecktarn', colors: ['#d7c8a3', '#b8a37a', '#8e7a55', '#6a5b3f'], seed: 22 }),
  T('des3', 'Desert Digital', 'Desert', { style: 'digital', colors: ['#d6c7a1', '#bba67c', '#9b8460', '#7a6a50'], seed: 23, pixelSize: 8 }),
  T('des5', 'Desert Spots', 'Desert', { style: 'spots', colors: ['#d2c3a0', '#b7a57f', '#9a8a6a', '#7d6a4e'], seed: 25, scale: 1.2, softness: 0.02, grain: 0.2 }),
  T('des4', 'Dune', 'Desert', { style: 'organic', colors: ['#e5d6b3', '#cdb68b', '#a98d63', '#7f6747'], seed: 24, randomness: 0.4, scale: 0.7 }),
  // Arctic
  T('arc1', 'Snow Camo', 'Arctic', { style: 'camo', colors: ['#f2f4f5', '#c9d1d7', '#8c98a2', '#4d5862'], seed: 31 }),
  T('arc2', 'Arctic Digital', 'Arctic', { style: 'digital', colors: ['#eef1f3', '#cfd6dc', '#9ea9b2', '#5f6a74'], seed: 32, pixelSize: 6 }),
  T('arc4', 'Snow Spots', 'Arctic', { style: 'spots', colors: ['#eef1f3', '#c6ced5', '#98a3ad', '#6b7680'], seed: 34, scale: 1.3, softness: 0.02 }),
  T('arc3', 'Ice Splinter', 'Arctic', { style: 'abstract', colors: ['#f4f6f8', '#dbe2e7', '#b1bcc5', '#7d8994'], seed: 33, detail: 0.8 }),
  // Urban
  T('urb1', 'Urban Grey', 'Urban', { style: 'camo', colors: ['#7b8087', '#4f545a', '#2c2f33', '#a8acb1'], seed: 41 }),
  T('urb2', 'City Digital', 'Urban', { style: 'digital', colors: ['#8e9399', '#5d6268', '#33373b', '#16181a'], seed: 42, pixelSize: 10 }),
  T('urb3', 'Concrete Blocks', 'Urban', { style: 'geometric', colors: ['#6c7076', '#4a4e53', '#909499', '#2a2c2f'], seed: 44 }),
  T('urb4', 'Night Urban', 'Urban', { style: 'woodland', colors: ['#2c3036', '#1b1d21', '#3e434a', '#0b0c0d'], seed: 43 }),
  // Olive
  T('oli1', 'Olive Drab', 'Olive', { style: 'camo', colors: ['#5b6133', '#3b3f22', '#7d8048', '#22241a'], seed: 51 }),
  T('oli2', 'Olive Pixel', 'Olive', { style: 'pixel', colors: ['#5b6133', '#3b3f22', '#7d8048', '#a3a46b'], seed: 52, pixelSize: 12, randomness: 0.3 }),
  T('oli3', 'Olive Organic', 'Olive', { style: 'organic', colors: ['#3b3f22', '#5b6133', '#7d8048', '#a3a46b'], seed: 53 }),
  // Earth
  T('ear1', 'Earth Woodland', 'Earth Tones', { style: 'woodland', colors: ['#8f6b43', '#6b4a2b', '#3c2a1a', '#b59a6d'], seed: 61 }),
  T('ear2', 'Mud', 'Earth Tones', { style: 'noise', colors: ['#2a231b', '#4b3a28', '#6b543a', '#8f7552'], seed: 62, detail: 0.9, grain: 0.3 }),
  T('ear3', 'Bark', 'Earth Tones', { style: 'brush', colors: ['#5a4430', '#3c2c1e', '#7a5f42', '#21180f'], seed: 63, scale: 1.5 }),
  // Digital
  T('dig1', 'Digital Woodland', 'Digital', { style: 'digital', colors: ['#6a7246', '#4a5532', '#5c4732', '#1d1e19'], seed: 71, pixelSize: 8 }),
  T('dig2', 'Digital Fine', 'Digital', { style: 'digital', colors: ['#77804f', '#525c37', '#3a3524', '#a6a27a'], seed: 72, pixelSize: 4, shapeSize: 'small' }),
  T('dig3', 'Pixel Storm', 'Digital', { style: 'pixel', colors: ['#5a6066', '#3a3e43', '#8b9096', '#1f2124'], seed: 73, pixelSize: 6, randomness: 0.2 }),
  T('dig4', 'Digital Navy', 'Digital', { style: 'digital', colors: ['#1f3350', '#0f1a2b', '#3a5578', '#6a86a8'], seed: 74, pixelSize: 8 }),
  // Abstract
  T('abs1', 'Shards', 'Abstract', { style: 'abstract', colors: ['#3a4a2a', '#6b7a44', '#5a4632', '#1b1c18', '#a8a27a'], seed: 81, detail: 0.9 }),
  T('abs2', 'Geo Triangles', 'Abstract', { style: 'geometric', colors: ['#2e3b26', '#4d5f37', '#6f7f4a', '#3f3022'], seed: 84 }),
  T('abs3', 'Chevron', 'Abstract', { style: 'geometric', colors: ['#3a3f45', '#5a6168', '#8a9198', '#1c1e21'], seed: 87 }),
  T('abs4', 'Topo Lines', 'Abstract', { style: 'organic', colors: ['#20241c', '#39402e', '#565f42', '#7b8459', '#a3ab7d'], seed: 85, scale: 0.6, randomness: 1 }),
  // Custom
  T('cus1', 'Blank Camo', 'Custom', { style: 'custom', colors: ['#7a8b4a', '#4b3a26', '#c9b98f', '#1b1c18'], seed: 91 }),
  T('cus2', 'Fabric Grain', 'Custom', { style: 'noise', colors: ['#5c6239', '#4c5230', '#6b7144'], seed: 92, grain: 0.6, scale: 2.5 }),
];
