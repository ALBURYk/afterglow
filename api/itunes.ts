import type { VercelRequest, VercelResponse } from '@vercel/node';

// /api/itunes?term=...      → song search (iTunes Search API)
// /api/itunes?preview=<url> → official 30s preview bytes (CORS-free for Web Audio)

const ALLOWED_PREVIEW_HOSTS = /(^|\.)(apple\.com|mzstatic\.com)$/i;

type ItunesTrack = {
  trackName?: string;
  artistName?: string;
  releaseDate?: string;
  primaryGenreName?: string;
  previewUrl?: string;
  trackViewUrl?: string;
  artworkUrl100?: string;
};

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const term = typeof req.query.term === 'string' ? req.query.term.trim() : '';
  const preview = typeof req.query.preview === 'string' ? req.query.preview : '';

  try {
    if (preview) return await proxyPreview(preview, res);
    if (!term) return res.status(400).json({ error: 'term or preview is required' });

    const country = typeof req.query.country === 'string' ? req.query.country.slice(0, 2) : 'US';
    const url = `https://itunes.apple.com/search?media=music&entity=song&limit=8&country=${encodeURIComponent(country)}&term=${encodeURIComponent(term.slice(0, 120))}`;
    const r = await fetch(url);
    if (!r.ok) return res.status(502).json({ error: `itunes ${r.status}` });
    const data = (await r.json()) as { results?: ItunesTrack[] };

    const songs = (data.results ?? [])
      .filter((t) => t.trackName && t.artistName)
      .map((t) => ({
        title: t.trackName!,
        artist: t.artistName!,
        year: t.releaseDate ? new Date(t.releaseDate).getFullYear() : undefined,
        genre: t.primaryGenreName,
        previewUrl: t.previewUrl,
        externalUrl: t.trackViewUrl,
        artworkUrl: t.artworkUrl100?.replace('100x100', '600x600'),
        source: 'itunes' as const,
      }));

    res.setHeader('cache-control', 'public, max-age=3600');
    return res.status(200).json({ songs });
  } catch (e) {
    console.warn('itunes: failed', (e as Error).message);
    return res.status(502).json({ error: 'itunes unavailable' });
  }
}

async function proxyPreview(raw: string, res: VercelResponse) {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return res.status(400).json({ error: 'bad url' });
  }
  if (url.protocol !== 'https:' || !ALLOWED_PREVIEW_HOSTS.test(url.hostname)) {
    return res.status(403).json({ error: 'host not allowed' });
  }
  const r = await fetch(url);
  if (!r.ok) return res.status(502).json({ error: `preview ${r.status}` });
  const buf = Buffer.from(await r.arrayBuffer());
  res.setHeader('content-type', r.headers.get('content-type') ?? 'audio/mp4');
  res.setHeader('cache-control', 'public, max-age=86400');
  return res.status(200).send(buf);
}
