// Saved days are always re-derived with the current rules, so the whole diary stays one system.
import { explain } from '../system/explain';
import { mergeMood } from '../system/mood';
import { deriveTokens, type RuleContext } from '../system/rules';
import type { DayEntry } from '../types';

export const ruleContext = (day: Pick<DayEntry, 'analysis' | 'song'>): RuleContext => ({
  photoPalette: day.analysis.photo.palette,
  songYear: day.song.year,
  songGenre: day.song.genre,
});

export function withCurrentRules(day: DayEntry): DayEntry {
  const mood = mergeMood(day.analysis.text, day.analysis.photo, day.analysis.music);
  const tokens = deriveTokens(mood, ruleContext(day));
  return { ...day, mood, tokens };
}

export const reasonsFor = (day: DayEntry) => explain(day.tokens, day.mood, ruleContext(day));

export const tokensKey = (day: Pick<DayEntry, 'tokens' | 'id'>) => `${day.id}:${JSON.stringify(day.tokens)}`;
