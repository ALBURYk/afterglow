import Meyda from 'meyda';
import type { MusicAnalysis, SongRef } from '../types';
import { estimateBpm, estimateEnergy, estimateFromMetadata, keyFromChroma } from './audioFeatures';

const ANALYSIS_RATE = 22050;
const CHROMA_FRAME = 4096;

/** Search iTunes via our proxy. */
export async function searchSongs(query: string): Promise<SongRef[]> {
  const q = query.trim();
  if (!q) return [];
  try {
    const res = await fetch(`/api/itunes?term=${encodeURIComponent(q)}`);
    if (!res.ok) throw new Error(`status ${res.status}`);
    const json = (await res.json()) as { songs?: SongRef[] };
    return json.songs ?? [];
  } catch (e) {
    console.warn('searchSongs: failed', (e as Error).message);
    return [];
  }
}

export const isLink = (s: string) => /^https?:\/\//i.test(s.trim());

/** Spotify / Apple Music / YouTube link → matching iTunes songs (the link is kept as externalUrl). */
export async function resolveSongLink(link: string): Promise<SongRef[]> {
  try {
    const res = await fetch(`/api/itunes?link=${encodeURIComponent(link.trim())}`);
    if (!res.ok) throw new Error(`status ${res.status}`);
    return ((await res.json()) as { songs?: SongRef[] }).songs ?? [];
  } catch (e) {
    console.warn('resolveSongLink: failed', (e as Error).message);
    return [];
  }
}

/** Same-origin URL of the official preview (goes through /api/itunes). */
export const previewSrc = (song: SongRef) =>
  song.previewUrl ? `/api/itunes?preview=${encodeURIComponent(song.previewUrl)}` : undefined;

/** Decode to mono at ANALYSIS_RATE. */
async function decodeMono(data: ArrayBuffer): Promise<Float32Array> {
  const probe = new AudioContext();
  const decoded = await probe.decodeAudioData(data);
  void probe.close();
  const length = Math.ceil(decoded.duration * ANALYSIS_RATE);
  const off = new OfflineAudioContext(1, length, ANALYSIS_RATE);
  const src = off.createBufferSource();
  src.buffer = decoded;
  src.connect(off.destination);
  src.start();
  const rendered = await off.startRendering();
  return rendered.getChannelData(0);
}

function meanChroma(x: Float32Array): number[] {
  Meyda.sampleRate = ANALYSIS_RATE;
  Meyda.bufferSize = CHROMA_FRAME;
  const acc = new Array(12).fill(0);
  let frames = 0;
  // every 2nd frame is plenty for a key estimate
  for (let o = 0; o + CHROMA_FRAME <= x.length; o += CHROMA_FRAME * 2) {
    const chroma = Meyda.extract('chroma', x.subarray(o, o + CHROMA_FRAME)) as unknown as number[] | null;
    if (!chroma) continue;
    for (let i = 0; i < 12; i++) acc[i] += chroma[i];
    frames++;
  }
  return frames ? acc.map((v) => v / frames) : acc;
}

export type MusicAnalysisResult = MusicAnalysis & { key?: string };

/** BPM / energy / mode from the user's file or the official preview; metadata guess if audio is unavailable. */
export async function analyzeMusic(song: SongRef, file?: Blob): Promise<MusicAnalysisResult> {
  try {
    let data: ArrayBuffer;
    if (file) data = await file.arrayBuffer();
    else {
      const src = previewSrc(song);
      if (!src) throw new Error('no preview');
      const res = await fetch(src);
      if (!res.ok) throw new Error(`preview ${res.status}`);
      data = await res.arrayBuffer();
    }
    // analyse at most 45 s from the middle part
    const full = await decodeMono(data);
    const max = 45 * ANALYSIS_RATE;
    const start = full.length > max ? Math.floor((full.length - max) / 2) : 0;
    const x = full.subarray(start, start + max);

    const key = keyFromChroma(meanChroma(x));
    return { bpm: estimateBpm(x, ANALYSIS_RATE), energy: estimateEnergy(x), major: key.major, key: key.key, measured: true };
  } catch (e) {
    console.warn('analyzeMusic: using metadata estimate', (e as Error).message);
    return estimateFromMetadata(song.genre, song.year);
  }
}
