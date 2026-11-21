import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { heuristicAnalysis } from '../src/analysis/heuristic.js';
import { LlmTextAnalysis, TextAnalysisSchema } from '../src/analysis/schema.js';
import { burst, identify, spendMemory } from './_lib/guard.js';

const SYSTEM = `Ты помогаешь вести личный дневник. По записи о дне верни JSON:
- valence 0..1: насколько день светлый (0 — тяжёлый, 1 — радостный)
- energy 0..1: насколько насыщенный (0 — тихий, 1 — суетный, шумный)
- intimacy 0..1: 1 — с близкими людьми, 0 — один или среди чужих
- timeOfDay, season: когда происходит главное (если не сказано — по смыслу)
- places, people, keyDetails: до 5 коротких конкретных деталей из текста (запахи, предметы, цвета)
- title: название папки дня, 3–7 слов, тёплый дневниковый тон, конкретные детали, без кавычек и точки. Пример: «Осенний парк и какао»
- caption: одна короткая строка от первого лица, как подпись под фото, до 80 символов
Не ставь диагнозов и не оценивай человека — только атмосферу дня. Пиши на языке записи.`;

let client: Anthropic | null = null;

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

  if (!process.env.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_AUTH_TOKEN) {
    return res.status(200).json(fallback());
  }

  try {
    client ??= new Anthropic();
    const response = await client.messages.parse({
      model: 'claude-opus-5-5',
      max_tokens: 2000,
      output_config: { effort: 'low', format: zodOutputFormat(LlmTextAnalysis) },
      system: SYSTEM,
      messages: [{ role: 'user', content: text }],
    });
    if (response.stop_reason === 'refusal' || !response.parsed_output) {
      console.warn('analyze: no parsed output, using heuristic', response.stop_reason);
      return res.status(200).json(fallback());
    }
    const parsed = TextAnalysisSchema.safeParse(response.parsed_output);
    if (!parsed.success) {
      console.warn('analyze: schema mismatch, using heuristic');
      return res.status(200).json(fallback());
    }
    return res.status(200).json({ ...parsed.data, source: 'llm', quota });
  } catch (error) {
    if (error instanceof Anthropic.APIError) console.warn(`analyze: API error ${error.status}`);
    else console.warn('analyze: failed', (error as Error).message);
    return res.status(200).json(fallback());
  }
}

function safeJson(s: string) {
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
}
