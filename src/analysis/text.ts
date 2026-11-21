import type { TextAnalysis } from '../types';
import { heuristicAnalysis } from './heuristic';
import { TextAnalysisSchema } from './schema';

export type TextAnalysisResult = TextAnalysis & { source: 'llm' | 'heuristic' };

/** Calls /api/analyze; any failure falls back to the local heuristic. */
export async function analyzeText(text: string): Promise<TextAnalysisResult> {
  try {
    const res = await fetch('/api/analyze', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text }),
    });
    if (!res.ok) throw new Error(`status ${res.status}`);
    const json = await res.json();
    const parsed = TextAnalysisSchema.safeParse(json);
    if (!parsed.success) throw new Error('bad shape');
    return { ...parsed.data, source: json.source === 'llm' ? 'llm' : 'heuristic' };
  } catch (e) {
    console.warn('analyzeText: fallback to heuristic', (e as Error).message);
    return { ...heuristicAnalysis(text), source: 'heuristic' };
  }
}
