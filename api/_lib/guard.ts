// Spam protection + free daily limit for the serverless API.
// Identity: verified Google ID token (signed-in) or a hashed IP (guest).
// Counters: Upstash Redis REST when configured (shared across instances), in-memory otherwise.
import { createHash } from 'node:crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { promoProUntil } from './promo.js';
import { hasActivePro } from './stripe.js';

const GOOGLE_JWKS = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));

export type Plan = 'guest' | 'free' | 'pro';

/** Free memories per day by plan. */
export const LIMITS: Record<Plan, number> = {
  guest: Number(process.env.DAILY_MEMORIES_GUEST) || 3,
  free: Number(process.env.DAILY_MEMORIES_USER) || 5,
  pro: Number(process.env.DAILY_MEMORIES_PRO) || 20,
};

/** Until payments exist, Pro is granted by e-mail (team, jury, early supporters). */
const proEmails = () =>
  new Set(
    (process.env.PRO_EMAILS ?? '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );

export type Identity = { key: string; signedIn: boolean; plan: Plan; email?: string; name?: string; proUntil?: string };

function clientIp(req: VercelRequest): string {
  const fwd = req.headers['x-forwarded-for'];
  const first = (Array.isArray(fwd) ? fwd[0] : fwd)?.split(',')[0]?.trim();
  return first || req.socket?.remoteAddress || 'unknown';
}

const hash = (s: string) => createHash('sha256').update(`afterglow:${s}`).digest('hex').slice(0, 16);

export async function identify(req: VercelRequest, opts: { fresh?: boolean } = {}): Promise<Identity> {
  const auth = req.headers.authorization;
  const clientId = process.env.GOOGLE_CLIENT_ID || process.env.VITE_GOOGLE_CLIENT_ID;
  if (auth?.startsWith('Bearer ') && clientId) {
    try {
      const { payload } = await jwtVerify(auth.slice(7), GOOGLE_JWKS, {
        issuer: ['https://accounts.google.com', 'accounts.google.com'],
        audience: clientId,
      });
      if (payload.sub) {
        const email = String(payload.email ?? '').toLowerCase();
        // Pro: invited e-mail, an active Stripe subscription, or a redeemed promo code on this verified e-mail
        const verified = !!payload.email_verified;
        const paid = verified && (proEmails().has(email) || (await hasActivePro(email, opts.fresh)));
        const sb = req.headers['x-supabase-auth'];
        const promo = verified && !paid ? await promoProUntil(email, typeof sb === 'string' ? sb : undefined, opts.fresh) : null;
        const plan: Plan = paid || promo ? 'pro' : 'free';
        return { key: `u:${hash(String(payload.sub))}`, signedIn: true, plan, email, name: payload.name as string, ...(promo ? { proUntil: promo } : {}) };
      }
    } catch {
      console.warn('guard: invalid google token');
    }
  }
  // GUEST_PLAN=pro: local demo recording only (never set it on Vercel)
  return { key: `ip:${hash(clientIp(req))}`, signedIn: false, plan: process.env.GUEST_PLAN === 'pro' ? 'pro' : 'guest' };
}

// ---------- counters ----------
const mem = new Map<string, { n: number; exp: number }>();

async function upstash(cmds: (string | number)[][]): Promise<unknown[] | null> {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  try {
    const r = await fetch(`${url}/pipeline`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify(cmds),
    });
    if (!r.ok) return null;
    return ((await r.json()) as { result: unknown }[]).map((x) => x.result);
  } catch {
    return null;
  }
}

async function incr(key: string, ttlSec: number, by = 1): Promise<number> {
  const res = await upstash([['INCRBY', key, by], ['EXPIRE', key, ttlSec, 'NX']]);
  if (res) return Number(res[0]);
  const now = Date.now();
  const cur = mem.get(key);
  const entry = cur && cur.exp > now ? cur : { n: 0, exp: now + ttlSec * 1000 };
  entry.n += by;
  mem.set(key, entry);
  if (mem.size > 5000) for (const [k, v] of mem) if (v.exp <= now) mem.delete(k);
  return entry.n;
}

async function peek(key: string): Promise<number> {
  const res = await upstash([['GET', key]]);
  if (res) return Number(res[0] ?? 0);
  const cur = mem.get(key);
  return cur && cur.exp > Date.now() ? cur.n : 0;
}

const today = () => new Date().toISOString().slice(0, 10);

/** Burst limit: at most `max` calls of `name` per `windowSec` per identity. Sends 429 and returns false when exceeded. */
export async function burst(res: VercelResponse, id: Identity, name: string, max: number, windowSec = 60): Promise<boolean> {
  const slot = Math.floor(Date.now() / 1000 / windowSec);
  const n = await incr(`b:${name}:${id.key}:${slot}`, windowSec + 5);
  if (n <= max) return true;
  res.setHeader('retry-after', String(windowSec));
  res.status(429).json({ error: 'too many requests', reason: 'burst' });
  return false;
}

export type Quota = { used: number; limit: number; left: number; signedIn: boolean; plan: Plan; proUntil?: string };

const quotaKey = (id: Identity) => `q:mem:${id.key}:${today()}`;
const limitFor = (id: Identity) => LIMITS[id.plan];

export async function readQuota(id: Identity): Promise<Quota> {
  const used = await peek(quotaKey(id));
  const limit = limitFor(id);
  return { used, limit, left: Math.max(0, limit - used), signedIn: id.signedIn, plan: id.plan, proUntil: id.proUntil };
}

/** Spends one memory from today's free limit. Sends 429 with the quota and returns null when it is used up. */
export async function spendMemory(res: VercelResponse, id: Identity): Promise<Quota | null> {
  const limit = limitFor(id);
  const used = await incr(quotaKey(id), 26 * 3600);
  const quota = { used: Math.min(used, limit), limit, left: Math.max(0, limit - used), signedIn: id.signedIn, plan: id.plan, proUntil: id.proUntil };
  if (used > limit) {
    await incr(quotaKey(id), 26 * 3600, -1); // a refused attempt does not count
    res.status(429).json({ error: 'daily limit reached', reason: 'quota', quota: { ...quota, used: limit, left: 0 } });
    return null;
  }
  return quota;
}
