// Pure color helpers (HSL in degrees / 0..1).
import type { Hex } from '../types';

export type Hsl = { h: number; s: number; l: number };

export const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));

export function hexToHsl(hex: Hex): Hsl {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  const n = m ? parseInt(m[1], 16) : 0x808080;
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return { h: h * 60, s, l };
}

export function hslToHex({ h, s, l }: Hsl): Hex {
  const hh = (((h % 360) + 360) % 360) / 360;
  const ss = clamp(s);
  const ll = clamp(l);
  const f = (t: number) => {
    t = (t + 1) % 1;
    const q = ll < 0.5 ? ll * (1 + ss) : ll + ss - ll * ss;
    const p = 2 * ll - q;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  const to = (x: number) => Math.round(clamp(x) * 255).toString(16).padStart(2, '0');
  return `#${to(f(hh + 1 / 3))}${to(f(hh))}${to(f(hh - 1 / 3))}`;
}

/** Signed shortest angular distance from a to b, in degrees (-180..180]. */
export function hueDelta(a: number, b: number): number {
  return ((((b - a) % 360) + 540) % 360) - 180;
}

/** Rotate hue toward target by at most maxDeg. */
export function pullHue(h: number, target: number, maxDeg: number): number {
  const d = hueDelta(h, target);
  const step = Math.sign(d) * Math.min(Math.abs(d), maxDeg);
  return (h + step + 360) % 360;
}
