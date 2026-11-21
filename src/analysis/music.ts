import type { MusicAnalysis, SongRef } from '../types';

/** Search iTunes via /api/itunes. Implemented in phase 2. */
export async function searchSongs(_query: string): Promise<SongRef[]> {
  return [];
}

/** BPM / energy / mode from preview or user file. Implemented in phase 2. */
export async function analyzeMusic(_song: SongRef, _file?: Blob): Promise<MusicAnalysis> {
  throw new Error('analyzeMusic: not implemented');
}
