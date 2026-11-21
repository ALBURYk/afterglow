import { authFetch } from '../store/auth';
import { QuotaError, setQuota, type Quota } from '../store/quota';
import type { TextAnalysis } from '../types';
import { heuristicAnalysis } from './heuristic';
import { TextAnalysisSchema } from './schema';

export type TextAnalysisResult = TextAnalysis & { source: 'llm' | 'heuristic' };

/** Calls /api/analyze (spends one free memory). Network/LLM failures fall back to the local heuristic; the daily limit does not. */
export async function analyzeText(text: string): Promise<TextAnalysisResult> {
  let res: Response;
  try {
    res = await authFetch('/api/analyze', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text }),
    });
  } catch (e) {
    console.warn('analyzeText: offline, heuristic', (e as Error).message);
    return { ...heuristicAnalysis(text), source: 'heuristic' };
  }
  if (res.status === 429) {
    const body = (await res.json().catch(() => ({}))) as { quota?: Quota };
    setQuota(body.quota);
    throw new QuotaError(body.quota);
  }
  try {
    if (!res.ok) throw new Error(`status ${res.status}`);
    const json = await res.json();
    setQuota(json.quota);
    const parsed = TextAnalysisSchema.safeParse(json);
    if (!parsed.success) throw new Error('bad shape');
    return { ...parsed.data, source: json.source === 'llm' ? 'llm' : 'heuristic' };
  } catch (e) {
    console.warn('analyzeText: fallback to heuristic', (e as Error).message);
    return { ...heuristicAnalysis(text), source: 'heuristic' };
  }
}
