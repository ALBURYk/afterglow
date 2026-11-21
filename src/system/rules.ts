import type { CaptionFont, DesignTokens, GrainType, Hex, MoodVector, ParticleKind, StyleId, Transition, VoiceProfile } from '../types';
import { clamp, hexToHsl, hslToHex, pullHue, type Hsl } from './color';
import { bpmFromTempo } from './mood';
import { STYLES } from './styles';

/** Inputs besides the mood that the rules may read. All optional except the palette. */
export type RuleContext = {
  photoPalette: Hex[];
  songYear?: number;
  songGenre?: string;
  /** words of the entry (text, places, details) — only for what hangs in the air: rain, city lights */
  keywords?: string;
};

const WARM_HUE = 35; // amber
const COOL_HUE = 215; // steel blue
const MAX_HUE_PULL = 28;

/** Quadrant valence × energy; neutral quiet days → zen. */
export function pickStyle(m: MoodVector): StyleId {
  if (Math.abs(m.valence - 0.5) < 0.12 && m.energy < 0.55) return 'zen';
  if (m.valence >= 0.5) return m.energy >= 0.5 ? 'collage' : 'monet';
  return m.energy >= 0.5 ? 'kandinsky' : 'film';
}

export type GenreKind = 'electronic' | 'rock' | 'jazz' | 'hiphop' | 'classical' | 'other';

export function genreKind(genre?: string): GenreKind {
  const g = (genre ?? '').toLowerCase();
  if (/electr|techno|house|dance|edm|trance|ambient|synth/.test(g)) return 'electronic';
  if (/hip|rap|r&b|soul|funk/.test(g)) return 'hiphop';
  if (/jazz|vocal|swing|blues|standard/.test(g)) return 'jazz';
  if (/rock|punk|indie|alternative|metal|grunge/.test(g)) return 'rock';
  if (/classic|orchestr|piano|soundtrack|score/.test(g)) return 'classical';
  return 'other';
}

/** Song era/genre → grain type & base amount. */
export function grainFor(year: number | undefined, genre: string | undefined): { type: GrainType; base: number } {
  if (genreKind(genre) === 'electronic') return { type: 'fine', base: 0.18 };
  if (year !== undefined && year < 1975) return { type: 'film16', base: 0.5 };
  if (year !== undefined && year < 2000) return { type: 'film35', base: 0.36 };
  return { type: 'fine', base: 0.22 };
}

/** Song era/genre → handwriting font of the caption. */
export function captionFontFor(year: number | undefined, genre: string | undefined): CaptionFont {
  const kind = genreKind(genre);
  if (kind === 'jazz' || kind === 'classical' || (year !== undefined && year < 1975)) return 'marck';
  if (kind === 'rock') return 'amatic';
  if (kind === 'electronic' || kind === 'hiphop') return 'neucha';
  return 'caveat';
}

export function voiceFor(m: MoodVector): VoiceProfile {
  // intense but heavy days: low voice, pushed pace (pressure, not play)
  if (m.energy > 0.6 && m.valence < 0.45) return { kind: 'low', rate: 1.02 + 0.08 * m.tempo };
  if (m.energy > 0.6) return { kind: 'lively', rate: 1.08 + 0.1 * m.tempo };
  if (m.valence < 0.4 && m.energy < 0.45) return { kind: 'low', rate: 0.88 };
  if (m.intimacy > 0.6) return { kind: 'warm', rate: 0.95 };
  return { kind: 'soft', rate: 0.92 };
}

/** Season effect: what hangs in the air of that day (rendered for Pro). */
const RAIN = /дожд|ливн|\brain|lluv|pluie|pleut|regen|chuva|жаңбыр/i;
const SNOW = /снег|снеж|\bsnow|nieve|neige|schnee|\bneve\b/i;
const CITY = /город|огн|офис|улиц|неон|фонар|\bcity|lights|office|street|neon|ciudad|ville|stadt|cidade|қала/i;

export function particlesFor(m: MoodVector, keywords = ''): ParticleKind {
  const dark = m.timeOfDay === 'evening' || m.timeOfDay === 'night';
  if (RAIN.test(keywords)) return 'rain';
  if (SNOW.test(keywords) || m.season === 'winter') return 'snow';
  if (m.valence > 0.75 && m.energy > 0.65) return 'confetti'; // a celebration
  if (dark && CITY.test(keywords)) return 'bokeh'; // city lights out of focus
  if (m.timeOfDay === 'night') return 'stars';
  if (m.season === 'autumn') return 'leaves';
  if (m.season === 'spring') return 'petals';
  if (m.timeOfDay === 'evening') return 'fireflies';
  if (m.timeOfDay === 'morning' || m.warmth > 0.65) return 'sunrays';
  return 'motes';
}

/** How far (deg) and toward which pole the palette hue is pulled. Warmth only — never valence. */
export function hueShift(warmth: number): { target: number; deg: number } {
  const a = (warmth - 0.5) * 2; // -1 cold … 1 warm
  return { target: a >= 0 ? WARM_HUE : COOL_HUE, deg: Math.abs(a) * MAX_HUE_PULL };
}

const NIGHT_DIM: Record<MoodVector['timeOfDay'], number> = { morning: -0.03, day: 0, evening: 0.06, night: 0.13 };

/** Palette is built from the photo palette and shifted, not picked from fixed colors. */
export function buildPalette(m: MoodVector, style: StyleId, saturation: number, photoPalette: Hex[]): DesignTokens['palette'] {
  const src = (photoPalette.length ? photoPalette : ['#8a8580']).map(hexToHsl);
  // pad to 3 photo colors with analogous neighbours of the dominant one
  while (src.length < 3) {
    const d = src[0];
    src.push({ h: d.h + (src.length === 1 ? 24 : -24), s: d.s * 0.85, l: clamp(d.l + (src.length === 1 ? 0.12 : -0.12)) });
  }
  const { target, deg } = hueShift(m.warmth);
  const lightShift = (m.valence - 0.5) * 0.16 - NIGHT_DIM[m.timeOfDay];

  const def = STYLES[style].bg;
  const bgL = clamp(def.l - (def.l > 0.5 ? NIGHT_DIM[m.timeOfDay] * 0.6 : 0), 0.05, 0.96);
  // photo colors must stay readable against the background
  const [lo, hi] = bgL < 0.5 ? [bgL + 0.24, 0.92] : [0.08, bgL - 0.16];

  const shift = (c: Hsl): Hsl => ({
    h: pullHue(c.h, target, deg),
    s: clamp(c.s * saturation),
    l: clamp(c.l + lightShift, lo, hi),
  });
  const [c1, c2, c3] = src.slice(0, 3).map(shift);

  const bg: Hsl = { h: c1.h, s: def.s * Math.min(1, saturation + 0.2), l: bgL };
  const ink: Hsl = bgL > 0.5 ? { h: c1.h, s: 0.25, l: 0.14 } : { h: c1.h, s: 0.12, l: 0.9 };

  return [hslToHex(bg), hslToHex(c1), hslToHex(c2), hslToHex(c3), hslToHex(ink)];
}

/** MoodVector → DesignTokens. Pure & deterministic. */
export function deriveTokens(m: MoodVector, ctx: RuleContext): DesignTokens {
  const style = pickStyle(m);
  const def = STYLES[style];
  const bpm = bpmFromTempo(m.tempo);

  // BPM → cut rate (in beats) ; minor → slower
  const cutRateSec = clamp((def.beatsPerCut * 60) / bpm * (m.major ? 1 : 1.18), 1.2, 16);
  // quiet days pulse on half-beats
  const pulseBpm = m.energy < 0.4 ? bpm / 2 : bpm;

  // energy → motion amplitude & transition hardness
  const motionAmp = clamp((0.15 + 0.65 * m.energy + 0.2 * m.tempo) * def.motionFactor);
  let transition: Transition = def.transition;
  if ((style === 'monet' || style === 'zen') && m.energy > 0.45) transition = 'dissolve';
  if (style === 'film' && m.energy > 0.42) transition = 'wipe';

  // minor → more air & lower saturation; alone → a bit more air
  const airiness = clamp(def.airBase + (m.major ? 0 : 0.14) + (1 - m.intimacy) * 0.08, 0, 0.85);
  const saturation = clamp((0.7 + 0.45 * m.valence + 0.15 * m.energy) * def.saturationFactor * (m.major ? 1 : 0.82), 0, 1.5);

  const blur = clamp(def.blurBase + (1 - m.energy) * 0.2 + (m.timeOfDay === 'night' ? 0.08 : 0));

  const g = grainFor(ctx.songYear, ctx.songGenre);
  const grain = {
    type: style === 'collage' ? ('paper' as const) : g.type,
    amount: round(clamp(g.base * def.grainFactor)),
  };

  return {
    style,
    palette: buildPalette(m, style, saturation, ctx.photoPalette),
    grain,
    blur: round(blur),
    cutRateSec: round(cutRateSec),
    pulseBpm: round(pulseBpm),
    transition,
    motionAmp: round(motionAmp),
    airiness: round(airiness),
    saturation: round(saturation),
    captionFont: captionFontFor(ctx.songYear, ctx.songGenre),
    voice: { ...voiceFor(m), rate: round(voiceFor(m).rate) },
    particles: particlesFor(m, ctx.keywords),
  };
}

const round = (x: number) => Math.round(x * 100) / 100;
