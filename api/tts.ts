import type { VercelRequest, VercelResponse } from '@vercel/node';
import { burst, identify } from './_lib/guard.js';

// /api/tts — POST { text, voice: { kind, rate } } → audio/mpeg (ElevenLabs).
// Voice and speed come from the rules (tokens.voice): quiet warm voices for calm days, lively for intense ones.
// Synthesized stock voices only — no clones of real people.

type Kind = 'soft' | 'warm' | 'lively' | 'low';

const VOICES: Record<Kind, { id: string; stability: number; style: number }> = {
  soft: { id: process.env.ELEVENLABS_VOICE_SOFT || 'pFZP5JQG7iQjIQuC4Bku', stability: 0.55, style: 0.15 }, // Lily — velvety, calm
  warm: { id: process.env.ELEVENLABS_VOICE_WARM || 'JBFqnCBsd6RMkjVDRZzb', stability: 0.5, style: 0.25 }, // George — warm storyteller
  lively: { id: process.env.ELEVENLABS_VOICE_LIVELY || 'cgSgspJ2msm6clMCkdW9', stability: 0.35, style: 0.45 }, // Jessica — bright, playful
  low: { id: process.env.ELEVENLABS_VOICE_LOW || 'nPczCjzI2devNBz1zQrb', stability: 0.65, style: 0.1 }, // Brian — deep, slow
};

const MAX_CHARS = 700;

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const key = process.env.ELEVENLABS_API_KEY;
  if (!key) return res.status(501).json({ error: 'tts not configured' });

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body ?? {};
  const text = String(body.text ?? '').trim().slice(0, MAX_CHARS);
  if (!text) return res.status(400).json({ error: 'text is required' });
  const kind: Kind = (['soft', 'warm', 'lively', 'low'] as const).includes(body.voice?.kind) ? body.voice.kind : 'soft';
  const rate = Math.min(1.2, Math.max(0.7, Number(body.voice?.rate) || 1));
  const v = VOICES[kind];

  // each day is voiced once and cached on the client — a few calls per minute is plenty
  const id = await identify(req);
  if (!(await burst(res, id, 'tts', 4))) return;
  if (!(await burst(res, id, 'tts-day', id.plan === 'pro' ? 80 : id.signedIn ? 20 : 10, 86400))) return;

  try {
    const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${v.id}?output_format=mp3_44100_128`, {
      method: 'POST',
      headers: { 'xi-api-key': key, 'content-type': 'application/json', accept: 'audio/mpeg' },
      body: JSON.stringify({
        text,
        model_id: 'eleven_multilingual_v2',
        voice_settings: { stability: v.stability, similarity_boost: 0.75, style: v.style, use_speaker_boost: true, speed: rate },
      }),
    });
    if (!r.ok) {
      console.warn(`tts: elevenlabs ${r.status}`);
      return res.status(502).json({ error: `tts ${r.status}` });
    }
    const buf = Buffer.from(await r.arrayBuffer());
    res.setHeader('content-type', 'audio/mpeg');
    res.setHeader('cache-control', 'private, max-age=31536000');
    return res.status(200).send(buf);
  } catch (e) {
    console.warn('tts: failed', (e as Error).message);
    return res.status(502).json({ error: 'tts unavailable' });
  }
}
