// Demo days from public/demo/days.json, imported on first run (photos analysed locally, rules applied live).
import { analyzePhotos } from '../analysis/photo';
import { TextAnalysisSchema } from '../analysis/schema';
import { mergeMood } from '../system/mood';
import { deriveTokens } from '../system/rules';
import type { DayEntry, MusicAnalysis, SongRef } from '../types';
import { db, saveDay } from './db';
import { hiddenDemos } from './remove';

type DemoDay = {
  id: string;
  date: string;
  text: string;
  photos: string[];
  song: SongRef;
  text_analysis: unknown;
  music: MusicAnalysis;
  i18n?: DayEntry['i18n'];
};

let running: Promise<number> | null = null;

/** Imports demo days that are not in the archive yet. Returns how many were added. */
export function ensureDemoDays(): Promise<number> {
  running ??= (async () => {
    const res = await fetch('/demo/days.json');
    if (!res.ok) return 0;
    const { days } = (await res.json()) as { days: DemoDay[] };
    let added = 0;
    for (const d of days) {
      if (hiddenDemos().has(d.id)) continue; // the user deleted this demo day
      const existing = await db.days.get(d.id);
      if (existing?.i18n) continue;
      const text = TextAnalysisSchema.parse(d.text_analysis);
      const photos = await Promise.all(d.photos.map((u) => fetch(u).then((r) => r.blob())));
      const photo = await analyzePhotos(photos);
      const mood = mergeMood(text, photo, d.music);
      const tokens = deriveTokens(mood, {
        photoPalette: photo.palette,
        songYear: d.song.year,
        songGenre: d.song.genre,
        keywords: [d.text, ...text.places, ...text.keyDetails].join(' '),
      });
      const day: DayEntry = {
        id: d.id,
        date: d.date,
        createdAt: new Date(`${d.date}T20:00:00`).getTime(),
        text: d.text,
        photos,
        song: d.song,
        analysis: { text, photo, music: d.music },
        mood,
        tokens,
        title: text.title,
        caption: text.caption,
        isDemo: true,
        i18n: d.i18n,
      };
      await saveDay(day);
      added++;
    }
    return added;
  })().catch((e) => {
    console.warn('demo: import failed', (e as Error).message);
    running = null;
    return 0;
  });
  return running;
}
