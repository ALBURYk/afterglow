import type { VercelRequest, VercelResponse } from '@vercel/node';
import { heuristicAnalysis } from '../src/analysis/heuristic.js';
import { TextAnalysisSchema } from '../src/analysis/schema.js';
import { burst, identify, spendMemory } from './_lib/guard.js';
import { askJson, llmProvider } from './_lib/llm.js';

const SYSTEM = `You help keep a personal diary. Read the entry about one day and return a JSON object:
- valence 0..1: how bright the day felt (0 heavy, 1 joyful)
- energy 0..1: how full the day was (0 quiet, 1 busy and loud)
- intimacy 0..1: 1 with close people, 0 alone or among strangers
- timeOfDay ("morning"|"day"|"evening"|"night"), season ("winter"|"spring"|"summer"|"autumn"): when the main moment happened (guess from meaning if not said)
- places, people, keyDetails: arrays of up to 5 short concrete details from the text (smells, objects, colours)
- title: the day's folder name, 3-7 words, warm diary tone, concrete details, no quotes, no final period
- caption: one short first-person line like a photo caption, up to 80 characters
LANGUAGE RULE: write places, people, keyDetails, title and caption in the SAME language as the entry.
English entry → English answer. Russian entry → Russian answer. Never translate the entry into another language.
Do not diagnose or judge the person — describe only the atmosphere of the day.
Return only the JSON object with exactly these keys.`;

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const body = typeof req.body === 'string' ? safeJson(req.body) : req.body;
  const text = String(body?.text ?? '').slice(0, 4000).trim();
  if (!text) return res.status(400).json({ error: 'text is required' });

  // spam protection + free daily limit: one memory = one analysis
  const id = await identify(req);
  if (!(await burst(res, id, 'analyze', 6))) return;
  const quota = await spendMemory(res, id);
  if (!quota) return;

  const fallback = () => ({ ...heuristicAnalysis(text), source: 'heuristic' as const, quota });

  if (!llmProvider()) return res.status(200).json(fallback());

  const answer = await askJson(SYSTEM, `Answer language: ${entryLanguage(text)}.

Entry:
${text}`);
  const parsed = TextAnalysisSchema.safeParse(answer);
  if (!parsed.success) {
    if (answer) console.warn('analyze: schema mismatch, using heuristic');
    return res.status(200).json(fallback());
  }
  return res.status(200).json({ ...parsed.data, source: 'llm', quota });
}

/** Script of the entry → the language the model must answer in (models drift toward Russian otherwise). */
function entryLanguage(text: string): string {
  const letters = text.replace(/[^\p{L}]/gu, '');
  const cyr = (letters.match(/[Ѐ-ӿ]/g) ?? []).length;
  if (cyr > letters.length * 0.5) return /[әғқңөұүһі]/i.test(text) ? 'Kazakh' : 'Russian';
  return 'the language of the entry (it is written in Latin script — e.g. English stays English)';
}

function safeJson(s: string) {
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
}
