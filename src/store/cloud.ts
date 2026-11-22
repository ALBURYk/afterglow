// Cloud diary (Supabase): the same days on every device after Google sign-in.
// Optional — without VITE_SUPABASE_* the diary stays local only. Row Level Security keeps every row and file private
// to its owner (see supabase/schema.sql). User-uploaded song files are never uploaded (only links/previews).
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { DayEntry } from '../types';
import { db, saveDay } from './db';
import { isComplete } from './days';

const URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
const BUCKET = 'day-files';

export const cloudEnabled = !!(URL && KEY);
const supabase: SupabaseClient | null = cloudEnabled ? createClient(URL!, KEY!) : null;

export const SYNC_EVENT = 'afterglow:sync';
const announce = () => window.dispatchEvent(new Event(SYNC_EVENT));

async function userId(): Promise<string | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.user.id ?? null;
}

/** Called with the Google ID token from our sign-in button. */
export async function cloudSignIn(idToken: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.auth.signInWithIdToken({ provider: 'google', token: idToken });
  if (error) {
    console.warn('cloud: sign-in failed', error.message);
    return;
  }
  void syncAll();
}

/** On page load with a still-valid Google sign-in: reuse the cloud session or open it with that token. */
export async function cloudRestore(idToken: string): Promise<void> {
  if (!supabase) return;
  if (await userId()) return syncAll();
  return cloudSignIn(idToken);
}

export async function cloudSignOut(): Promise<void> {
  await supabase?.auth.signOut();
}

/** The Supabase session token, sent to our API so it can see a redeemed promo code. */
export async function cloudAccessToken(): Promise<string | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

export type PromoResult = { status: 'ok' | 'already' | 'invalid' | 'exhausted' | 'signin' | 'error'; pro_until?: string };

/** Redeems a Pro promo code (atomic in the database: at most max_uses people per code). */
export async function redeemPromo(code: string): Promise<PromoResult> {
  if (!supabase) return { status: 'error' };
  if (!(await userId())) return { status: 'signin' };
  const { data, error } = await supabase.rpc('redeem_promo', { p_code: code });
  if (error) {
    console.warn('promo: redeem failed', error.message);
    return { status: 'error' };
  }
  return data as PromoResult;
}

/** Downscale photos before upload: phone photos are 3–8 MB, the scene uses ≤1600 px. */
async function shrink(blob: Blob, max = 1600): Promise<Blob> {
  if (!blob.type.startsWith('image/')) return blob;
  try {
    const bmp = await createImageBitmap(blob);
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k);
    c.height = Math.round(bmp.height * k);
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close();
    return await new Promise((res) => c.toBlob((b) => res(b ?? blob), 'image/jpeg', 0.86));
  } catch {
    return blob;
  }
}

type CloudFiles = { photos: string[]; voice: string | null };
type CloudData = Omit<DayEntry, 'photos' | 'voice' | 'cover' | 'songFile'> & { files: CloudFiles };

async function upload(path: string, blob: Blob, contentType: string) {
  const { error } = await supabase!.storage.from(BUCKET).upload(path, blob, { upsert: true, contentType });
  if (error) throw new Error(error.message);
}

/** Uploads one day (text & analysis → table, photos & voice → storage). Demo days stay local. */
export async function pushDay(day: DayEntry): Promise<void> {
  if (!supabase || day.isDemo) return;
  const uid = await userId();
  if (!uid) return;
  try {
    const photos: string[] = [];
    for (let i = 0; i < day.photos.length; i++) {
      const path = `${uid}/${day.id}/photo-${i}.jpg`;
      await upload(path, await shrink(day.photos[i]), 'image/jpeg');
      photos.push(path);
    }
    let voice: string | null = null;
    if (day.voice) {
      voice = `${uid}/${day.id}/voice.mp3`;
      await upload(voice, day.voice, 'audio/mpeg');
    }
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { photos: _p, voice: _v, cover: _c, songFile: _s, ...rest } = day;
    const data: CloudData = { ...rest, files: { photos, voice } };
    const { error } = await supabase.from('days').upsert({ id: day.id, date: day.date, data, updated_at: new Date().toISOString() });
    if (error) throw new Error(error.message);
  } catch (e) {
    console.warn('cloud: push failed', (e as Error).message);
  }
}

/** A voice-over generated later joins the cloud copy too. */
export async function pushVoice(dayId: string, voice: Blob): Promise<void> {
  if (!supabase) return;
  const uid = await userId();
  if (!uid) return;
  const day = await db.days.get(dayId);
  if (day && !day.isDemo) await pushDay({ ...day, voice });
}

/** Removes the day from the cloud: its row and every file in <user>/<day>/. */
export async function deleteCloudDay(dayId: string): Promise<void> {
  if (!supabase) return;
  const uid = await userId();
  if (!uid) return;
  try {
    const folder = `${uid}/${dayId}`;
    const { data: files } = await supabase.storage.from(BUCKET).list(folder);
    if (files?.length) await supabase.storage.from(BUCKET).remove(files.map((f) => `${folder}/${f.name}`));
    const { error } = await supabase.from('days').delete().eq('id', dayId);
    if (error) throw new Error(error.message);
  } catch (e) {
    console.warn('cloud: delete failed', (e as Error).message);
  }
}

async function download(path: string): Promise<Blob | null> {
  const { data, error } = await supabase!.storage.from(BUCKET).download(path);
  return error ? null : data;
}

let syncing: Promise<void> | null = null;

/** Two-way: local days missing in the cloud go up, cloud days missing on this device come down. */
export function syncAll(): Promise<void> {
  if (!supabase) return Promise.resolve();
  syncing ??= (async () => {
    const uid = await userId();
    if (!uid) return;
    const { data: rows, error } = await supabase.from('days').select('id, data');
    if (error) {
      console.warn('cloud: list failed', error.message);
      return;
    }
    const inCloud = new Set(rows.map((r) => r.id as string));
    const local = (await db.days.toArray()).filter((d) => !d.isDemo && isComplete(d));
    for (const d of local) if (!inCloud.has(d.id)) await pushDay(d);

    let pulled = 0;
    for (const r of rows) {
      if (await db.days.get(r.id as string)) continue;
      const cd = r.data as CloudData;
      const photos = (await Promise.all(cd.files.photos.map(download))).filter((b): b is Blob => !!b);
      const voice = cd.files.voice ? ((await download(cd.files.voice)) ?? undefined) : undefined;
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { files: _f, ...day } = cd;
      await saveDay({ ...day, photos, voice });
      pulled++;
    }
    if (pulled || local.some((d) => !inCloud.has(d.id))) announce();
  })()
    .catch((e) => console.warn('cloud: sync failed', (e as Error).message))
    .finally(() => {
      syncing = null;
    });
  return syncing;
}

// on load: an existing cloud session syncs right away
if (supabase)
  void userId().then((id) => {
    if (id) void syncAll();
  });
