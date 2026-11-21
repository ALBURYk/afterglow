import { translate, type Key, type Lang } from '../i18n/core';
import type { DesignTokens, MoodVector } from '../types';
import { bpmFromTempo } from './mood';
import { genreKind, hueShift, type RuleContext } from './rules';

const level = (x: number) => (x < 0.38 ? 'low' : x > 0.62 ? 'high' : 'mid');

/**
 * DesignTokens + MoodVector → 4–6 human reasons «input → visual decision», in the UI language.
 * Must mirror rules.ts: any rule change → update here.
 */
export function explain(t: DesignTokens, m: MoodVector, ctx?: Omit<RuleContext, 'photoPalette'>, lang: Lang = 'en'): string[] {
  const tr = (key: string, vars?: Record<string, string | number>) => translate(lang, key as Key, vars);
  const bpm = bpmFromTempo(m.tempo);
  const reasons: string[] = [];

  // 1. style from valence × energy
  reasons.push(
    tr('ex.style', {
      v: tr(`ex.v.${level(m.valence)}`),
      e: tr(`ex.e.${level(m.energy)}`),
      name: tr(`style.${t.style}.name`),
      why: tr(`style.${t.style}.why`),
    }),
  );

  // 2. song tempo & mode → cut rate, air, saturation
  const pace = t.cutRateSec >= 6 ? 'slow' : t.cutRateSec >= 3 ? 'mid' : 'fast';
  reasons.push(tr(m.major ? 'ex.song.major' : 'ex.song.minor', { bpm, pace: tr(`ex.pace.${pace}`), cut: t.cutRateSec }));

  // 3. warmth → hue shift (never valence)
  const warm = m.warmth >= 0.5;
  reasons.push(
    hueShift(m.warmth).deg < 6
      ? tr('ex.light.neutral')
      : tr('ex.light', {
          feel: tr(warm ? 'ex.feel.warm' : 'ex.feel.cold'),
          season: tr(`ex.season.${m.season}`),
          close: m.intimacy > 0.6 ? tr('ex.closeNear') : '',
          dir: tr(warm ? 'ex.dir.warm' : 'ex.dir.cold'),
        }),
  );

  // 4. energy → motion & transitions
  const pulseBpm = Math.round(t.pulseBpm);
  reasons.push(
    tr('ex.energy', {
      amp: tr(`ex.amp.${level(t.motionAmp)}`),
      trans: tr(`ex.trans.${t.transition}`),
      pulse: tr(t.pulseBpm < bpm ? 'ex.pulse.half' : 'ex.pulse.full', { bpm: pulseBpm }),
    }),
  );

  // 5. era / genre → grain & font
  if (ctx?.songYear || ctx?.songGenre) {
    const genre = ctx.songGenre && genreKind(ctx.songGenre) !== 'other' ? ctx.songGenre.toLowerCase() : '';
    const year = ctx.songYear ? tr('ex.year', { year: ctx.songYear }) : '';
    const src = [genre, year].filter(Boolean).join(', ');
    reasons.push(tr('ex.era', { src: src ? `(${src}) ` : '', grain: tr(`ex.grain.${t.grain.type}`), font: tr(`ex.font.${t.captionFont}`) }));
  }

  // 6. time of day / intimacy → light & voice
  const voice = t.voice.kind === 'low' && t.voice.rate > 1 ? 'lowTense' : t.voice.kind;
  const who = m.intimacy > 0.6 ? 'close' : m.intimacy < 0.35 ? 'alone' : 'crowd';
  reasons.push(
    tr('ex.last', {
      time: tr(`ex.time.${m.timeOfDay}`),
      who: tr(`ex.who.${who}`),
      darker: m.timeOfDay === 'night' || m.timeOfDay === 'evening' ? tr('ex.darker') : '',
      voice: tr(`ex.voice.${voice}`),
    }),
  );

  return reasons.slice(0, 6);
}
