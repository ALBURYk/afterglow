import type { MoodVector, MusicAnalysis, PhotoAnalysis, Season, TextAnalysis } from '../types';
import { clamp } from './color';

export const BPM_MIN = 60;
export const BPM_MAX = 180;

export const normalizeBpm = (bpm: number) => clamp((bpm - BPM_MIN) / (BPM_MAX - BPM_MIN));
export const bpmFromTempo = (tempo: number) => Math.round(BPM_MIN + clamp(tempo) * (BPM_MAX - BPM_MIN));

export const SEASON_WARMTH: Record<Season, number> = {
  winter: 0.15,
  spring: 0.55,
  summer: 0.85,
  autumn: 0.65,
};

/**
 * merge(text, photo, music) → MoodVector. Pure.
 * Text carries the meaning, the song colours it, the photo lights it.
 */
export function mergeMood(text: TextAnalysis, photo: PhotoAnalysis, music: MusicAnalysis): MoodVector {
  const tempo = normalizeBpm(music.bpm);
  const modeValence = music.major ? 0.75 : 0.3;

  return {
    valence: clamp(0.6 * text.valence + 0.2 * modeValence + 0.2 * photo.brightness),
    energy: clamp(0.5 * text.energy + 0.3 * music.energy + 0.2 * tempo),
    // photo + season + text (close people read as warmth)
    warmth: clamp(0.5 * photo.warmth + 0.3 * SEASON_WARMTH[text.season] + 0.2 * text.intimacy),
    intimacy: clamp(text.intimacy),
    tempo,
    major: music.major,
    timeOfDay: text.timeOfDay,
    season: text.season,
  };
}
