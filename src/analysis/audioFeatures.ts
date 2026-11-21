// Pure audio feature extraction (no Web Audio here, so it is testable in node).
import { clamp } from '../system/color';
import type { MusicAnalysis } from '../types';

const FRAME = 1024;
const HOP = 512;

/** Onset-strength envelope: half-wave-rectified rise of log energy in a full and a "bright" (differenced) band. */
export function onsetEnvelope(x: Float32Array): Float32Array {
  const n = Math.max(0, Math.floor((x.length - FRAME) / HOP));
  const env = new Float32Array(n);
  let prevFull = 0, prevBright = 0;
  for (let f = 0; f < n; f++) {
    let e = 0, eb = 0;
    const o = f * HOP;
    for (let i = 0; i < FRAME; i++) {
      const s = x[o + i];
      e += s * s;
      const d = s - (i > 0 ? x[o + i - 1] : s);
      eb += d * d;
    }
    const full = Math.log1p(1000 * e / FRAME);
    const bright = Math.log1p(1000 * eb / FRAME);
    env[f] = Math.max(0, full - prevFull) + Math.max(0, bright - prevBright);
    prevFull = full;
    prevBright = bright;
  }
  // remove slow trend (local mean) so autocorrelation sees beats, not loudness swells
  const out = new Float32Array(n);
  const w = 8;
  for (let i = 0; i < n; i++) {
    let s = 0, c = 0;
    for (let j = Math.max(0, i - w); j <= Math.min(n - 1, i + w); j++) { s += env[j]; c++; }
    out[i] = Math.max(0, env[i] - s / c);
  }
  return out;
}

/** Tempo by autocorrelation of the onset envelope, with a soft prior around 115 BPM against octave errors. */
export function estimateBpm(x: Float32Array, sampleRate: number, min = 60, max = 180): number {
  const env = onsetEnvelope(x);
  const fps = sampleRate / HOP;
  const lagMin = Math.floor((60 * fps) / max);
  const lagMax = Math.ceil((60 * fps) / min);
  if (env.length < lagMax * 2) return 100;

  let best = 0, bestLag = lagMin;
  const scores: number[] = [];
  for (let lag = lagMin; lag <= lagMax; lag++) {
    let s = 0;
    for (let i = lag; i < env.length; i++) s += env[i] * env[i - lag];
    s /= env.length - lag;
    const bpm = (60 * fps) / lag;
    const prior = Math.exp(-0.5 * (Math.log2(bpm / 115) / 0.9) ** 2);
    scores[lag] = s;
    if (s * prior > best) { best = s * prior; bestLag = lag; }
  }
  // parabolic refinement of the peak
  const a = scores[bestLag - 1] ?? scores[bestLag], b = scores[bestLag], c = scores[bestLag + 1] ?? scores[bestLag];
  const denom = a - 2 * b + c;
  const shift = denom !== 0 ? clamp(0.5 * (a - c) / denom, -0.5, 0.5) : 0;
  return Math.round((60 * fps) / (bestLag + shift));
}

/** Loudness + onset density → energy 0..1. */
export function estimateEnergy(x: Float32Array): number {
  let s = 0;
  for (let i = 0; i < x.length; i++) s += x[i] * x[i];
  const rms = Math.sqrt(s / Math.max(1, x.length));
  const db = 20 * Math.log10(rms + 1e-9);
  const loud = clamp((db + 30) / 20); // -30 dBFS quiet … -10 dBFS loud master
  const env = onsetEnvelope(x);
  let on = 0;
  for (let i = 0; i < env.length; i++) on += env[i];
  const density = clamp((on / Math.max(1, env.length)) / 0.25);
  return clamp(0.65 * loud + 0.35 * density);
}

// Krumhansl–Kessler key profiles
const MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
const NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

function corr(a: number[], b: number[]): number {
  const ma = a.reduce((s, x) => s + x, 0) / a.length;
  const mb = b.reduce((s, x) => s + x, 0) / b.length;
  let num = 0, da = 0, db = 0;
  for (let i = 0; i < a.length; i++) {
    num += (a[i] - ma) * (b[i] - mb);
    da += (a[i] - ma) ** 2;
    db += (b[i] - mb) ** 2;
  }
  return num / Math.sqrt(da * db || 1);
}

/** Mean chroma (C..B) → key & mode. */
export function keyFromChroma(chroma: number[]): { key: string; major: boolean; confidence: number } {
  let best = { key: 'C', major: true, r: -Infinity };
  for (let k = 0; k < 12; k++) {
    const rot = chroma.map((_, i) => chroma[(i + k) % 12]);
    const rM = corr(rot, MAJOR);
    const rm = corr(rot, MINOR);
    if (rM > best.r) best = { key: NOTES[k], major: true, r: rM };
    if (rm > best.r) best = { key: NOTES[k], major: false, r: rm };
  }
  return { key: best.key + (best.major ? '' : 'm'), major: best.major, confidence: clamp(best.r) };
}

/** When no audio is available: rough guess from iTunes genre and year. */
export function estimateFromMetadata(genre?: string, year?: number): MusicAnalysis {
  const g = (genre ?? '').toLowerCase();
  const table: [RegExp, number, number, boolean][] = [
    [/techno|house|trance|dance|edm|electronic/, 126, 0.85, false],
    [/metal|punk|hard rock/, 150, 0.9, false],
    [/hip|rap/, 92, 0.7, false],
    [/r&b|soul/, 88, 0.5, true],
    [/rock|alternative|indie/, 120, 0.7, true],
    [/pop|k-pop/, 112, 0.65, true],
    [/jazz|vocal|standard|swing/, 100, 0.4, true],
    [/blues/, 80, 0.45, false],
    [/classic|piano|ambient|new age|soundtrack/, 72, 0.25, false],
    [/folk|singer|country|acoustic/, 96, 0.4, true],
  ];
  const hit = table.find(([re]) => re.test(g));
  const [bpm, energy, major] = hit ? [hit[1], hit[2], hit[3]] : [104, 0.5, true];
  // older recordings: a little calmer
  const age = year ? clamp((2020 - year) / 60) : 0;
  return { bpm, energy: clamp(energy - 0.1 * age), major, measured: false };
}
