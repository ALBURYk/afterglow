// text + photos + song → analyses → MoodVector → DesignTokens → DayEntry
import { explain } from '../system/explain';
import { mergeMood } from '../system/mood';
import { deriveTokens } from '../system/rules';
import type { DayEntry, SongRef } from '../types';
import { analyzeMusic } from './music';
import { analyzePhotos } from './photo';
import { analyzeText } from './text';

export type DayInput = {
  text: string;
  photos: Blob[];
  song: SongRef;
  songFile?: Blob;
  date?: string; // YYYY-MM-DD
};

export type BuildProgress = (step: 'text' | 'photo' | 'music' | 'rules') => void;

export async function buildDay(input: DayInput, onStep?: BuildProgress): Promise<DayEntry & { reasons: string[] }> {
  onStep?.('text');
  const [text, photo, music] = await Promise.all([
    analyzeText(input.text),
    (onStep?.('photo'), analyzePhotos(input.photos)),
    (onStep?.('music'), analyzeMusic(input.song, input.songFile)),
  ]);

  onStep?.('rules');
  const mood = mergeMood(text, photo, music);
  const ctx = {
    photoPalette: photo.palette,
    songYear: input.song.year,
    songGenre: input.song.genre,
    keywords: [input.text, ...text.places, ...text.keyDetails].join(' '),
  };
  const tokens = deriveTokens(mood, ctx);
  const reasons = explain(tokens, mood, ctx);

  console.info('[afterglow] mood', mood, { textSource: text.source, music });

  return {
    id: crypto.randomUUID(),
    date: input.date ?? new Date().toISOString().slice(0, 10),
    createdAt: Date.now(),
    text: input.text,
    photos: input.photos,
    song: input.song,
    songFile: input.songFile,
    analysis: { text, photo, music },
    mood,
    tokens,
    title: text.title,
    caption: text.caption,
    reasons,
  };
}
