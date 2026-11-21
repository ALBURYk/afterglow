// Stripe (test or live, by key). Stripe is the source of truth for Pro: an active subscription on the user's e-mail.
import Stripe from 'stripe';

let client: Stripe | null = null;
export function getStripe(): Stripe | null {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return null;
  client ??= new Stripe(key);
  return client;
}

const cache = new Map<string, { pro: boolean; exp: number }>();
const TTL = 5 * 60_000;

/** true if this e-mail has an active (or trialing) Afterglow subscription. Cached for 5 minutes. */
export async function hasActivePro(email: string, fresh = false): Promise<boolean> {
  const stripe = getStripe();
  if (!stripe || !email) return false;
  const hit = cache.get(email);
  if (!fresh && hit && hit.exp > Date.now()) return hit.pro;
  let pro = false;
  try {
    const customers = await stripe.customers.list({ email, limit: 10 });
    for (const c of customers.data) {
      const subs = await stripe.subscriptions.list({ customer: c.id, status: 'all', limit: 10 });
      if (subs.data.some((s) => s.status === 'active' || s.status === 'trialing')) {
        pro = true;
        break;
      }
    }
  } catch (e) {
    console.warn('stripe: lookup failed', (e as Error).message);
    return hit?.pro ?? false;
  }
  cache.set(email, { pro, exp: Date.now() + TTL });
  return pro;
}

export const originOf = (headers: Record<string, string | string[] | undefined>) => {
  const o = headers.origin;
  if (typeof o === 'string' && /^https?:\/\//.test(o)) return o;
  const host = headers['x-forwarded-host'] ?? headers.host;
  const proto = headers['x-forwarded-proto'] ?? 'https';
  return `${proto}://${host}`;
};
