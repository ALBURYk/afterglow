// Saved days are always re-derived with the current rules, so the whole diary stays one system.
import { explain } from '../system/explain';
import { mergeMood } from '../system/mood';
import { deriveTokens, type RuleContext } from '../system/rules';
import type { Lang } from '../i18n/core';
import type { DayEntry } from '../types';

export const ruleContext = (day: Pick<DayEntry, 'analysis' | 'song' | 'text'>): RuleContext => ({
  keywords: [day.text, ...day.analysis.text.places, ...day.analysis.text.keyDetails].join(' '),
  photoPalette: day.analysis.photo.palette,
  songYear: day.song.year,
  songGenre: day.song.genre,
});

export function withCurrentRules(day: DayEntry): DayEntry {
  const mood = mergeMood(day.analysis.text, day.analysis.photo, day.analysis.music);
  const tokens = deriveTokens(mood, ruleContext(day));
  return { ...day, mood, tokens };
}

export const reasonsFor = (day: DayEntry, lang: Lang = 'en') => explain(day.tokens, day.mood, ruleContext(day), lang);

/** The entry in the interface language when a translation exists (demo days). */
export function localize(day: DayEntry, lang: Lang): DayEntry & { textLang: string } {
  const tr = day.i18n?.[lang];
  if (tr) return { ...day, ...tr, textLang: lang };
  return { ...day, textLang: day.i18n ? 'en' : '' };
}

export const tokensKey = (day: Pick<DayEntry, 'tokens' | 'id'>) => `${day.id}:${JSON.stringify(day.tokens)}`;

/** A record is usable only with its analysis and photos (guards against partial or foreign data). */
export const isComplete = (d: Partial<DayEntry> | undefined): d is DayEntry =>
  !!d && !!d.id && !!d.date && Array.isArray(d.photos) && !!d.analysis?.text && !!d.analysis?.photo && !!d.analysis?.music && !!d.song;
