// Constant frame layout shared by the live scene (DOM) and the video export (canvas).
import type { CaptionFont, DesignTokens } from '../types';

export const CAPTION_FONT: Record<CaptionFont, string> = {
  caveat: "'Caveat', cursive",
  marck: "'Marck Script', cursive",
  amatic: "'Amatic SC', cursive",
  neucha: "'Neucha', cursive",
};
const CAPTION_SIZE: Record<CaptionFont, number> = { caveat: 1, marck: 0.9, amatic: 1.15, neucha: 0.85 };

export const CAPTION_START = 1.2; // s before the hand starts writing

export const fmtSceneDate = (iso: string, locale: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' });

/** Faster songs write faster. */
export const captionCharDelay = (tokens: DesignTokens) => Math.min(0.09, Math.max(0.03, 30 / (tokens.pulseBpm * 12)));

/** Long lines get a smaller hand so the caption stays inside its band. */
export const captionScale = (tokens: DesignTokens, length: number) =>
  CAPTION_SIZE[tokens.captionFont] * (length > 34 ? Math.max(0.74, 34 / length) : 1);

/** Font sizes as a share of the frame width (cqw in the DOM). */
export const SIZES = { date: 0.024, title: 0.052, caption: 0.062 };
