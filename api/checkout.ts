import type { VercelRequest, VercelResponse } from '@vercel/node';
import { currentProCents } from '../src/shared/pricing.js';
import { burst, identify } from './_lib/guard.js';
import { getStripe, originOf } from './_lib/stripe.js';

// POST /api/checkout → { url } of a Stripe Checkout page for Afterglow Pro (monthly subscription).
// The card is entered on Stripe's page; our server never sees card data.
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const stripe = getStripe();
  if (!stripe) return res.status(501).json({ error: 'payments not configured' });

  const id = await identify(req);
  if (!(await burst(res, id, 'checkout', 5))) return;
  if (!id.signedIn || !id.email) return res.status(401).json({ error: 'sign in first' });
  if (id.plan === 'pro') return res.status(409).json({ error: 'already pro' });

  const origin = originOf(req.headers);
  try {
    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: 'usd',
            unit_amount: currentProCents(),
            recurring: { interval: 'month' },
            product_data: {
              name: 'Afterglow Pro',
              description: '20 memories a day, up to 12 photos, season effects, 60-second video without watermark',
            },
          },
        },
      ],
      customer_email: id.email,
      client_reference_id: id.key,
      subscription_data: { metadata: { email: id.email, app: 'afterglow' } },
      success_url: `${origin}/pro?paid=1`,
      cancel_url: `${origin}/pro?canceled=1`,
    });
    return res.status(200).json({ url: session.url });
  } catch (e) {
    console.warn('checkout: failed', (e as Error).message);
    return res.status(502).json({ error: 'checkout unavailable' });
  }
}
