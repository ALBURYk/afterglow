// «Afterglow for you»: songs that fit the day before the user picks one.
// Same system as the scene: text + photo → mood → art mode; each mode has songs that share its feeling.
import { createRng } from '../system/seed';
import { mergeMood } from '../system/mood';
import { pickStyle } from '../system/rules';
import type { MoodVector, PhotoAnalysis, SongRef, StyleId } from '../types';
import { heuristicAnalysis } from './heuristic';
import { searchSongs } from './music';
import { analyzePhotos } from './photo';

/** iTunes queries per mode — the feeling of the mode in sound. */
const SEEDS: Record<StyleId, string[]> = {
  // light & calm: soft acoustic, warm voices
  monet: ['Norah Jones Come Away With Me', 'Jack Johnson Better Together', 'Bon Iver Skinny Love', 'Fleetwood Mac Dreams', 'Kings of Convenience Misread', 'The Beatles Here Comes the Sun'],
  // tense & fast: machines, pulse, pressure
  kandinsky: ['Daft Punk Harder Better Faster Stronger', 'Kraftwerk Computer Love', 'Muse Hysteria', 'The Prodigy Breathe', 'Radiohead 15 Step', 'Massive Attack Angel'],
  // heavy & quiet: nostalgia, old records
  film: ['Simon Garfunkel The Sound of Silence', 'Nat King Cole Autumn Leaves', 'Radiohead No Surprises', 'Lana Del Rey Video Games', 'Cigarettes After Sex Apocalypse', 'Johnny Cash Hurt'],
  // even & quiet: piano, air, pauses
  zen: ['Erik Satie Gymnopedie No 1', 'Ryuichi Sakamoto Merry Christmas Mr Lawrence', 'Brian Eno An Ending Ascent', 'Nils Frahm Says', 'Max Richter On the Nature of Daylight', 'Joe Hisaishi One Summers Day'],
  // bright & energetic: celebration, dancing
  collage: ['ABBA Dancing Queen', 'Earth Wind Fire September', 'Pharrell Williams Happy', 'Dua Lipa Levitating', 'Queen Dont Stop Me Now', 'Bruno Mars Uptown Funk'],
};

const NEUTRAL_SONG = { bpm: 100, energy: 0.5, measured: false };

export type Suggestions = { style: StyleId; mood: MoodVector; songs: SongRef[] };

/** Pure part: mood without a song yet → mode → 4 queries, deterministic for the same text. */
export function suggestionQueries(mood: MoodVector, seed: string, n = 4): { style: StyleId; queries: string[] } {
  const style = pickStyle(mood);
  const rng = createRng(seed);
  const pool = [...SEEDS[style]];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return { style, queries: pool.slice(0, n) };
}

export function moodBeforeSong(text: string, photo: PhotoAnalysis): MoodVector {
  const t = heuristicAnalysis(text);
  // the song is not chosen yet: let the text decide the mode, not a default song
  return mergeMood(t, photo, { ...NEUTRAL_SONG, energy: t.energy, major: t.valence >= 0.5 });
}

export async function suggestSongs(text: string, photos: Blob[]): Promise<Suggestions> {
  const photo = await analyzePhotos(photos);
  const mood = moodBeforeSong(text, photo);
  const { style, queries } = suggestionQueries(mood, text.trim().toLowerCase());
  // prefer the right artist (search may surface covers or features first)
  const artistHit = (q: string, s: SongRef) => s.artist.toLowerCase().includes(q.split(' ')[0].toLowerCase());
  const found = await Promise.all(
    queries.map((q) => searchSongs(q).then((r) => r.find((s) => s.previewUrl && artistHit(q, s)) ?? r.find((s) => s.previewUrl))),
  );
  const seen = new Set<string>();
  const songs = found.filter((s): s is SongRef => {
    if (!s) return false;
    const key = `${s.artist}|${s.title}`.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return { style, mood, songs };
}
