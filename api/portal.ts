import type { VercelRequest, VercelResponse } from '@vercel/node';
import { identify } from './_lib/guard.js';
import { getStripe, originOf } from './_lib/stripe.js';

// POST /api/portal → { url } of the Stripe customer portal (cancel / change card / invoices).
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const stripe = getStripe();
  if (!stripe) return res.status(501).json({ error: 'payments not configured' });
  const id = await identify(req);
  if (!id.signedIn || !id.email) return res.status(401).json({ error: 'sign in first' });
  try {
    const customer = (await stripe.customers.list({ email: id.email, limit: 1 })).data[0];
    if (!customer) return res.status(404).json({ error: 'no subscription' });
    const session = await stripe.billingPortal.sessions.create({ customer: customer.id, return_url: `${originOf(req.headers)}/pro` });
    return res.status(200).json({ url: session.url });
  } catch (e) {
    console.warn('portal: failed', (e as Error).message);
    return res.status(502).json({ error: 'portal unavailable' });
  }
}
