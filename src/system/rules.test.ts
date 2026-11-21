import { describe, expect, it } from 'vitest';
import type { MoodVector } from '../types';
import { hexToHsl } from './color';
import { explain } from './explain';
import { FIXTURES } from './fixtures';
import { mergeMood } from './mood';
import { deriveTokens, pickStyle } from './rules';

const run = (f: (typeof FIXTURES)[number]) => {
  const mood = mergeMood(f.text, f.photo, f.music);
  const ctx = { photoPalette: f.photo.palette, songYear: f.song.year, songGenre: f.song.genre };
  const tokens = deriveTokens(mood, ctx);
  return { mood, tokens, reasons: explain(tokens, mood, ctx) };
};

describe('mood', () => {
  it('keeps every axis in 0..1', () => {
    for (const f of FIXTURES) {
      const { mood } = run(f);
      for (const k of ['valence', 'energy', 'warmth', 'intimacy', 'tempo'] as const) {
        expect(mood[k]).toBeGreaterThanOrEqual(0);
        expect(mood[k]).toBeLessThanOrEqual(1);
      }
    }
  });
});

describe('rules: 5 contrasting days', () => {
  const expected: Record<string, string> = {
    'autumn-park': 'film',
    'office-night': 'kandinsky',
    birthday: 'collage',
    'rainy-morning': 'zen',
    'beach-friends': 'monet',
  };

  it.each(FIXTURES)('$label → expected style', (f) => {
    expect(run(f).tokens.style).toBe(expected[f.id]);
  });

  it('gives 5 different styles and 5 different token sets', () => {
    const all = FIXTURES.map((f) => run(f).tokens);
    expect(new Set(all.map((t) => t.style)).size).toBe(5);
    expect(new Set(all.map((t) => JSON.stringify(t))).size).toBe(5);
    expect(new Set(all.map((t) => t.cutRateSec)).size).toBe(5);
  });

  it('is deterministic', () => {
    for (const f of FIXTURES) expect(run(f).tokens).toEqual(run(f).tokens);
  });

  it('produces valid tokens', () => {
    for (const f of FIXTURES) {
      const t = run(f).tokens;
      expect(t.palette).toHaveLength(5);
      t.palette.forEach((c) => expect(c).toMatch(/^#[0-9a-f]{6}$/));
      const bgL = hexToHsl(t.palette[0]).l;
      t.palette.slice(1).forEach((c) => expect(Math.abs(hexToHsl(c).l - bgL)).toBeGreaterThan(0.12));
      expect(t.cutRateSec).toBeGreaterThanOrEqual(1.2);
      expect(t.saturation).toBeLessThanOrEqual(1.5);
      for (const x of [t.blur, t.motionAmp, t.airiness, t.grain.amount]) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(1);
      }
    }
  });

  it('kandinsky cuts faster than zen; collage moves more than zen', () => {
    const by = Object.fromEntries(FIXTURES.map((f) => [f.id, run(f).tokens]));
    expect(by['office-night'].cutRateSec).toBeLessThan(by['rainy-morning'].cutRateSec);
    expect(by.birthday.motionAmp).toBeGreaterThan(by['rainy-morning'].motionAmp);
    expect(by['rainy-morning'].airiness).toBeGreaterThan(by.birthday.airiness);
  });
});

describe('song always matters', () => {
  const base: MoodVector = {
    valence: 0.7, energy: 0.3, warmth: 0.6, intimacy: 0.5, tempo: 0.2, major: true, timeOfDay: 'day', season: 'summer',
  };
  const ctx = { photoPalette: ['#c08040', '#406080'] };

  it('faster BPM → faster cuts and stronger motion', () => {
    const slow = deriveTokens(base, ctx);
    const fast = deriveTokens({ ...base, tempo: 0.6 }, ctx);
    expect(fast.cutRateSec).toBeLessThan(slow.cutRateSec);
    expect(fast.motionAmp).toBeGreaterThan(slow.motionAmp);
  });

  it('minor → more air, lower saturation', () => {
    const maj = deriveTokens(base, ctx);
    const min = deriveTokens({ ...base, major: false }, ctx);
    expect(min.airiness).toBeGreaterThan(maj.airiness);
    expect(min.saturation).toBeLessThan(maj.saturation);
  });

  it('era / genre → grain and caption font', () => {
    const old = deriveTokens(base, { ...ctx, songYear: 1962, songGenre: 'Jazz' });
    const techno = deriveTokens(base, { ...ctx, songYear: 2021, songGenre: 'Techno' });
    expect(old.grain.type).toBe('film16');
    expect(techno.grain.type).toBe('fine');
    expect(old.captionFont).not.toBe(techno.captionFont);
  });
});

describe('voice-over follows the day', () => {
  const run1 = (id: string) => run(FIXTURES.find((f) => f.id === id)!).tokens.voice;
  it('tense night → low pushed voice, birthday → lively, rainy morning → calm', () => {
    expect(run1('office-night')).toMatchObject({ kind: 'low' });
    expect(run1('office-night').rate).toBeGreaterThan(1);
    expect(run1('birthday').kind).toBe('lively');
    expect(run1('rainy-morning').rate).toBeLessThan(1);
  });
});

describe('season effect (Pro)', () => {
  it('follows season, time of day and the mood', () => {
    const by = Object.fromEntries(FIXTURES.map((f) => [f.id, run(f).tokens.particles]));
    expect(by['autumn-park']).toBe('leaves');
    expect(by['office-night']).toBe('snow');
    expect(by.birthday).toBe('confetti');
    expect(by['beach-friends']).toBe('fireflies');
  });
  it('reads rain and city lights from the words of the day', async () => {
    const { particlesFor } = await import('./rules');
    const m: MoodVector = { valence: 0.5, energy: 0.3, warmth: 0.5, intimacy: 0.5, tempo: 0.3, major: true, timeOfDay: 'night', season: 'summer' };
    expect(particlesFor(m, 'Шёл дождь весь вечер')).toBe('rain');
    expect(particlesFor(m, 'walked through the city lights')).toBe('bokeh');
    expect(particlesFor(m, '')).toBe('stars');
    expect(particlesFor({ ...m, timeOfDay: 'morning' }, '')).toBe('sunrays');
  });
});

describe('not "sad = blue"', () => {
  it('valence does not change palette hue, only warmth does', () => {
    const m: MoodVector = {
      valence: 0.8, energy: 0.3, warmth: 0.5, intimacy: 0.5, tempo: 0.3, major: true, timeOfDay: 'day', season: 'spring',
    };
    const ctx = { photoPalette: ['#c08040'] };
    const happy = hexToHsl(deriveTokens(m, ctx).palette[1]).h;
    const sad = hexToHsl(deriveTokens({ ...m, valence: 0.2 }, ctx).palette[1]).h;
    expect(Math.abs(happy - sad)).toBeLessThan(2);
    const cold = hexToHsl(deriveTokens({ ...m, warmth: 0 }, ctx).palette[1]).h;
    expect(Math.abs(cold - happy)).toBeGreaterThan(15);
  });

  it('style is picked from two axes, never from one', () => {
    const m = (valence: number, energy: number) =>
      pickStyle({ valence, energy, warmth: 0.5, intimacy: 0.5, tempo: 0.5, major: true, timeOfDay: 'day', season: 'spring' });
    expect(m(0.2, 0.2)).not.toBe(m(0.2, 0.8));
    expect(m(0.8, 0.2)).not.toBe(m(0.8, 0.8));
  });
});

describe('explain', () => {
  it.each(FIXTURES)('$label → 4–6 clear reasons', (f) => {
    const { reasons, tokens } = run(f);
    expect(reasons.length).toBeGreaterThanOrEqual(4);
    expect(reasons.length).toBeLessThanOrEqual(6);
    reasons.forEach((r) => expect(r).toContain('→'));
    expect(reasons.join(' ')).toContain(String(tokens.cutRateSec));
  });

  it('prints reasons for review', () => {
    for (const f of FIXTURES) {
      const { reasons, tokens } = run(f);
      console.log(`\n[${f.label}] ${tokens.style} ${tokens.palette.join(' ')}\n  ` + reasons.join('\n  '));
    }
  });
});

describe('explain in every language', async () => {
  const { LANGS } = await import('../i18n/core');
  it.each(LANGS.map((l) => l.code))('%s: 6 complete reasons, no missing keys', (lang) => {
    for (const f of FIXTURES) {
      const { mood, tokens } = run(f);
      const reasons = explain(tokens, mood, { songYear: f.song.year, songGenre: f.song.genre }, lang);
      expect(reasons).toHaveLength(6);
      reasons.forEach((r) => {
        expect(r).toContain('→');
        expect(r).not.toMatch(/\{\w+\}|ex\.|style\./);
      });
    }
  });
});

describe('song suggestions', async () => {
  const { suggestionQueries } = await import('../analysis/suggest');
  it('follow the mode of the day and are stable for the same text', () => {
    const base: MoodVector = { valence: 0.85, energy: 0.8, warmth: 0.6, intimacy: 0.8, tempo: 0.5, major: true, timeOfDay: 'evening', season: 'summer' };
    const a = suggestionQueries(base, 'birthday with friends');
    expect(a.style).toBe('collage');
    expect(a.queries).toHaveLength(4);
    expect(suggestionQueries(base, 'birthday with friends')).toEqual(a);
    expect(suggestionQueries({ ...base, valence: 0.2, energy: 0.2 }, 'x').style).toBe('film');
  });
});
