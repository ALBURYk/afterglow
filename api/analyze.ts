import type { VercelRequest, VercelResponse } from '@vercel/node';
import { heuristicAnalysis } from '../src/analysis/heuristic.js';
import { TextAnalysisSchema } from '../src/analysis/schema.js';
import { burst, identify, spendMemory } from './_lib/guard.js';
import { askJson, llmProvider } from './_lib/llm.js';

const SYSTEM = `Ты помогаешь вести личный дневник. По записи о дне верни JSON:
- valence 0..1: насколько день светлый (0 — тяжёлый, 1 — радостный)
- energy 0..1: насколько насыщенный (0 — тихий, 1 — суетный, шумный)
- intimacy 0..1: 1 — с близкими людьми, 0 — один или среди чужих
- timeOfDay, season: когда происходит главное (если не сказано — по смыслу)
- places, people, keyDetails: до 5 коротких конкретных деталей из текста (запахи, предметы, цвета)
- title: название папки дня, 3–7 слов, тёплый дневниковый тон, конкретные детали, без кавычек и точки. Пример: «Осенний парк и какао»
- caption: одна короткая строка от первого лица, как подпись под фото, до 80 символов
Не ставь диагнозов и не оценивай человека — только атмосферу дня. Пиши на языке записи.
Ответ — только JSON-объект с ключами: valence (число), energy (число), intimacy (число),
timeOfDay ("morning"|"day"|"evening"|"night"), season ("winter"|"spring"|"summer"|"autumn"),
places, people, keyDetails (массивы строк), title (строка), caption (строка).`;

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

  const answer = await askJson(SYSTEM, text);
  const parsed = TextAnalysisSchema.safeParse(answer);
  if (!parsed.success) {
    if (answer) console.warn('analyze: schema mismatch, using heuristic');
    return res.status(200).json(fallback());
  }
  return res.status(200).json({ ...parsed.data, source: 'llm', quota });
}

function safeJson(s: string) {
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
}
