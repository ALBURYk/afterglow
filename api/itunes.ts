import type { VercelRequest, VercelResponse } from '@vercel/node';

// /api/itunes — stub, implemented in a later phase.
export default function handler(_req: VercelRequest, res: VercelResponse) {
  res.status(501).json({ error: 'itunes: not implemented' });
}
