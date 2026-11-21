import { Vibrant } from 'node-vibrant/browser';
import { clamp } from '../system/color';
import type { Hex, PhotoAnalysis } from '../types';

const SAMPLE = 96; // px, long side for pixel stats

type Stats = { brightness: number; contrast: number; warmth: number };

async function loadBitmap(blob: Blob): Promise<ImageBitmap> {
  return createImageBitmap(blob, { resizeQuality: 'low' });
}

/** Mean luminance, luminance std-dev and red-vs-blue balance from a small downscale. */
function pixelStats(bmp: ImageBitmap): Stats {
  const k = SAMPLE / Math.max(bmp.width, bmp.height);
  const w = Math.max(1, Math.round(bmp.width * k));
  const h = Math.max(1, Math.round(bmp.height * k));
  const canvas = new OffscreenCanvas(w, h);
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(bmp, 0, 0, w, h);
  const d = ctx.getImageData(0, 0, w, h).data;

  let sum = 0, sum2 = 0, warm = 0, n = 0;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255;
    const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    sum += y;
    sum2 += y * y;
    warm += r - b; // warm light pushes red over blue
    n++;
  }
  const mean = sum / n;
  const std = Math.sqrt(Math.max(0, sum2 / n - mean * mean));
  return {
    brightness: mean,
    contrast: clamp(std / 0.3),
    warmth: clamp(0.5 + (warm / n) * 2.2),
  };
}

async function paletteOf(blob: Blob): Promise<{ hex: Hex; pop: number }[]> {
  const url = URL.createObjectURL(blob);
  try {
    const palette = await Vibrant.from(url).quality(3).getPalette();
    return Object.values(palette)
      .filter((s): s is NonNullable<typeof s> => !!s)
      .map((s) => ({ hex: s.hex.toLowerCase(), pop: s.population }));
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Palette (most prominent first), brightness, contrast, warmth across all photos of the day. */
export async function analyzePhotos(photos: Blob[]): Promise<PhotoAnalysis> {
  if (!photos.length) return { palette: [], brightness: 0.5, contrast: 0.4, warmth: 0.5 };

  const swatches: { hex: Hex; pop: number }[] = [];
  const stats: Stats[] = [];
  for (const p of photos.slice(0, 6)) {
    try {
      const [sw, bmp] = await Promise.all([paletteOf(p), loadBitmap(p)]);
      swatches.push(...sw);
      stats.push(pixelStats(bmp));
      bmp.close();
    } catch (e) {
      console.warn('analyzePhotos: skip photo', (e as Error).message);
    }
  }
  if (!stats.length) return { palette: [], brightness: 0.5, contrast: 0.4, warmth: 0.5 };

  const avg = (k: keyof Stats) => stats.reduce((s, x) => s + x[k], 0) / stats.length;
  const palette = [...new Set(swatches.sort((a, b) => b.pop - a.pop).map((s) => s.hex))].slice(0, 6);
  return { palette, brightness: avg('brightness'), contrast: avg('contrast'), warmth: avg('warmth') };
}
