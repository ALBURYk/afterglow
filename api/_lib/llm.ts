// Text model for /api/analyze: Gemini (GEMINI_API_KEY) or DeepSeek (DEEPSEEK_API_KEY), plain fetch, JSON answer.
// Returns null when no key is set or the call fails — the caller then uses the local heuristic.

export const llmProvider = (): 'gemini' | 'deepseek' | null =>
  process.env.GEMINI_API_KEY ? 'gemini' : process.env.DEEPSEEK_API_KEY ? 'deepseek' : null;

const TIMEOUT_MS = 14_000;
const BUDGET_MS = 32_000;
// fast "lite" models first: the big Flash models are often overloaded (503) on the free tier
const GEMINI_MODELS = ['gemini-3.1-flash-lite', 'gemini-3.5-flash-lite', 'gemini-flash-lite-latest'];

async function geminiOnce(model: string, system: string, user: string, ms: number): Promise<string | null> {
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY! },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: [{ text: user }] }],
      generationConfig: { responseMimeType: 'application/json', temperature: 0.7 },
    }),
    signal: AbortSignal.timeout(ms),
  });
  if (!r.ok) throw new Error(`${model} ${r.status}`);
  const json = (await r.json()) as { candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[] };
  const parts = json.candidates?.[0]?.content?.parts ?? [];
  const raw = parts.filter((p) => !p.thought && p.text).map((p) => p.text).join('');
  parseJson(raw); // a broken answer moves on to the next model
  return raw;
}

/** JSON.parse that forgives code fences and trailing commas. */
function parseJson(raw: string): unknown {
  return JSON.parse(raw.trim().replace(/^```(?:json)?\s*|\s*```$/g, '').replace(/,\s*([}\]])/g, '$1'));
}

/** Tries GEMINI_MODEL, then the fallbacks, within one time budget. */
async function gemini(system: string, user: string): Promise<string | null> {
  const models = [...new Set([process.env.GEMINI_MODEL, ...GEMINI_MODELS].filter((m): m is string => !!m))];
  const end = Date.now() + BUDGET_MS;
  for (const model of models) {
    const left = end - Date.now();
    if (left < 2000) break;
    try {
      const out = await geminiOnce(model, system, user, Math.min(TIMEOUT_MS, left));
      if (out) return out;
    } catch (e) {
      console.warn('llm: gemini try failed', (e as Error).message);
    }
  }
  return null;
}

async function deepseek(system: string, user: string): Promise<string | null> {
  const r = await fetch('https://api.deepseek.com/chat/completions', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.DEEPSEEK_API_KEY}` },
    body: JSON.stringify({
      model: process.env.DEEPSEEK_MODEL || 'deepseek-chat',
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.7,
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!r.ok) throw new Error(`deepseek ${r.status}`);
  const json = (await r.json()) as { choices?: { message?: { content?: string } }[] };
  return json.choices?.[0]?.message?.content ?? null;
}

/** Asks the configured model for a JSON object. */
export async function askJson(system: string, user: string): Promise<unknown | null> {
  const provider = llmProvider();
  if (!provider) return null;
  try {
    const raw = provider === 'gemini' ? await gemini(system, user) : await deepseek(system, user);
    return raw ? parseJson(raw) : null;
  } catch (e) {
    console.warn(`llm: ${provider} failed`, (e as Error).message);
    return null;
  }
}
