// Pro from a promo code: the user's own redemption row in Supabase (read with their Supabase session, under RLS).
// No service key needed — the server only forwards the user's session and checks the row's e-mail matches Google.

const cache = new Map<string, { until: string | null; exp: number }>();
const TTL = 5 * 60_000;

/** Promo Pro expiry (ISO) for this verified e-mail, or null. Cached for 5 minutes. */
export async function promoProUntil(email: string, sbToken: string | undefined, fresh = false): Promise<string | null> {
  const url = process.env.VITE_SUPABASE_URL;
  const key = process.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !key || !email) return null;
  const hit = cache.get(email);
  if (!fresh && hit && hit.exp > Date.now()) return hit.until;
  if (!sbToken) return hit?.until ?? null;
  let until: string | null;
  try {
    const now = encodeURIComponent(new Date().toISOString());
    const r = await fetch(`${url}/rest/v1/promo_redemptions?select=email,pro_until&pro_until=gt.${now}&order=pro_until.desc`, {
      headers: { apikey: key, authorization: `Bearer ${sbToken}` },
      signal: AbortSignal.timeout(5000),
    });
    if (!r.ok) throw new Error(`status ${r.status}`);
    const rows = (await r.json()) as { email: string; pro_until: string }[];
    until = rows.find((x) => x.email === email)?.pro_until ?? null;
  } catch (e) {
    console.warn('promo: lookup failed', (e as Error).message);
    return hit?.until ?? null;
  }
  cache.set(email, { until, exp: Date.now() + TTL });
  return until;
}
