import { describe, expect, it } from 'vitest';
import { estimateBpm, estimateEnergy, estimateFromMetadata, keyFromChroma } from './audioFeatures';

const SR = 22050;

/** Kick on every beat + softer hi-hat on off-beats, seeded noise. */
function beatTrack(bpm: number, seconds: number, gain = 0.6): Float32Array {
  const x = new Float32Array(SR * seconds);
  const beat = (60 / bpm) * SR;
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  for (let b = 0; b * beat < x.length; b++) {
    const start = Math.round(b * beat);
    for (let i = 0; i < 2500 && start + i < x.length; i++) {
      x[start + i] += gain * Math.sin((2 * Math.PI * 60 * i) / SR) * Math.exp(-i / 600);
    }
    const off = Math.round(start + beat / 2);
    for (let i = 0; i < 600 && off + i < x.length; i++) x[off + i] += 0.15 * gain * rnd() * Math.exp(-i / 150);
  }
  return x;
}

describe('audio features', () => {
  it.each([72, 100, 128, 150])('finds %i BPM', (bpm) => {
    const est = estimateBpm(beatTrack(bpm, 20), SR);
    expect(Math.abs(est - bpm)).toBeLessThanOrEqual(3);
  });

  it('loud dense track has more energy than a quiet sparse one', () => {
    expect(estimateEnergy(beatTrack(140, 10, 0.9))).toBeGreaterThan(estimateEnergy(beatTrack(70, 10, 0.08)) + 0.25);
  });

  it('detects major vs minor from chroma', () => {
    // C major triad heavy: C E G
    const cMajor = [1, 0.1, 0.3, 0.1, 0.8, 0.4, 0.1, 0.9, 0.1, 0.3, 0.1, 0.3];
    // A minor triad heavy: A C E
    const aMinor = [0.8, 0.1, 0.3, 0.1, 0.7, 0.3, 0.1, 0.3, 0.2, 1, 0.1, 0.3];
    expect(keyFromChroma(cMajor)).toMatchObject({ key: 'C', major: true });
    expect(keyFromChroma(aMinor)).toMatchObject({ key: 'Am', major: false });
  });

  it('metadata fallback: Sinatra vs techno differ clearly', () => {
    const sinatra = estimateFromMetadata('Vocal', 1958);
    const techno = estimateFromMetadata('Techno', 2021);
    expect(techno.bpm - sinatra.bpm).toBeGreaterThan(20);
    expect(techno.energy - sinatra.energy).toBeGreaterThan(0.3);
    expect(sinatra.measured).toBe(false);
  });
});

describe('heuristic text analysis', async () => {
  const { heuristicAnalysis } = await import('./heuristic');
  it('reads close people, season and time of day', () => {
    const a = heuristicAnalysis('Осенний вечер в парке с мамой, пили какао и смеялись.');
    expect(a.intimacy).toBeGreaterThan(0.6);
    expect(a.season).toBe('autumn');
    expect(a.timeOfDay).toBe('evening');
    expect(a.valence).toBeGreaterThan(0.55);
    const words = a.title.split(/\s+/).length;
    expect(words).toBeGreaterThanOrEqual(3);
    expect(words).toBeLessThanOrEqual(7);
  });
  it('tense night at the office reads low valence, high energy, alone', () => {
    const a = heuristicAnalysis('Ночь в офисе, дедлайн, аврал, устал и злюсь, один среди мониторов.');
    expect(a.valence).toBeLessThan(0.4);
    expect(a.energy).toBeGreaterThan(0.5);
    expect(a.intimacy).toBeLessThan(0.4);
    expect(a.timeOfDay).toBe('night');
  });
});
