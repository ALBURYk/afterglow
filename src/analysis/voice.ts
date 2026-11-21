// Voice-over of the day: ElevenLabs via /api/tts (cached as mp3 in Dexie), pre-rendered mp3 for demo days,
// browser speech synthesis as the last fallback so «Послушать» always works.
import { authFetch } from '../store/auth';
import { db } from '../store/db';
import type { DayEntry, VoiceProfile } from '../types';

/** What the voice reads: the folder title, then the entry itself (bounded, cut at a sentence). */
export function speechText(day: Pick<DayEntry, 'title' | 'text'>, max = 650): string {
  const full = `${day.title}. ${day.text}`.replace(/\s+/g, ' ').trim();
  if (full.length <= max) return full;
  const cut = full.slice(0, max);
  const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
  return end > 80 ? cut.slice(0, end + 1) : `${cut}…`;
}

async function fetchTts(day: DayEntry): Promise<Blob | null> {
  try {
    const res = await authFetch('/api/tts', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text: speechText(day), voice: day.tokens.voice }),
    });
    if (!res.ok) return null;
    const blob = await res.blob();
    return blob.type.includes('audio') ? blob : null;
  } catch {
    return null;
  }
}

async function demoVoice(day: DayEntry): Promise<Blob | null> {
  if (!day.isDemo) return null;
  try {
    const res = await fetch(`/demo/voice/${day.id}.mp3`);
    if (!res.ok || !res.headers.get('content-type')?.includes('audio')) return null;
    return await res.blob();
  } catch {
    return null;
  }
}

/** Cached mp3 → demo mp3 → fresh TTS (then cached). null = use browser speech. */
export async function getVoice(day: DayEntry): Promise<Blob | null> {
  if (day.voice) return day.voice;
  const blob = (await demoVoice(day)) ?? (await fetchTts(day));
  if (blob) await db.days.update(day.id, { voice: blob }).catch(() => undefined);
  return blob;
}

/** Browser speech with the same voice profile: rate from the rules, pitch from the kind. */
export function browserSpeak(text: string, profile: VoiceProfile, onEnd: () => void): () => void {
  const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined;
  if (!synth) {
    onEnd();
    return () => undefined;
  }
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'ru-RU';
  const ru = synth.getVoices().filter((v) => v.lang.toLowerCase().startsWith('ru'));
  if (ru.length) u.voice = ru[0];
  u.rate = profile.rate;
  u.pitch = profile.kind === 'low' ? 0.8 : profile.kind === 'lively' ? 1.15 : 1;
  u.onend = onEnd;
  u.onerror = onEnd;
  synth.cancel();
  synth.speak(u);
  return () => {
    synth.cancel();
    onEnd();
  };
}
