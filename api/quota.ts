import type { VercelRequest, VercelResponse } from '@vercel/node';
import { identify, readQuota } from './_lib/guard.js';

// GET /api/quota → today's free memories for this visitor (guest by IP, more after Google sign-in)
export default async function handler(req: VercelRequest, res: VercelResponse) {
  // ?fresh=1 right after a payment: ask Stripe again instead of using the cache
  const id = await identify(req, { fresh: req.query.fresh === '1' });
  res.setHeader('cache-control', 'no-store');
  return res.status(200).json(await readQuota(id));
}
