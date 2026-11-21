import type { VercelRequest, VercelResponse } from '@vercel/node';
import { burst, identify } from './_lib/guard.js';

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

  const link = typeof req.query.link === 'string' ? req.query.link.trim() : '';
  const country = typeof req.query.country === 'string' ? req.query.country.slice(0, 2) : 'US';

  const id = await identify(req);
  if (!(await burst(res, id, preview ? 'preview' : 'search', preview ? 40 : 30))) return;

  try {
    if (preview) return await proxyPreview(preview, res);
    if (link) {
      const songs = await resolveLink(link, country);
      return res.status(200).json({ songs });
    }
    if (!term) return res.status(400).json({ error: 'term, link or preview is required' });

    res.setHeader('cache-control', 'public, max-age=3600');
    return res.status(200).json({ songs: await search(term, country) });
  } catch (e) {
    console.warn('itunes: failed', (e as Error).message);
    return res.status(502).json({ error: 'itunes unavailable' });
  }
}

const toSong = (t: ItunesTrack) => ({
  title: t.trackName!,
  artist: t.artistName!,
  year: t.releaseDate ? new Date(t.releaseDate).getFullYear() : undefined,
  genre: t.primaryGenreName,
  previewUrl: t.previewUrl,
  externalUrl: t.trackViewUrl,
  artworkUrl: t.artworkUrl100?.replace('100x100', '600x600'),
  source: 'itunes' as const,
});

async function itunes(url: string) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`itunes ${r.status}`);
  const data = (await r.json()) as { results?: ItunesTrack[] };
  return (data.results ?? []).filter((t) => t.trackName && t.artistName).map(toSong);
}

const search = (term: string, country: string) =>
  itunes(`https://itunes.apple.com/search?media=music&entity=song&limit=8&country=${encodeURIComponent(country)}&term=${encodeURIComponent(term.slice(0, 120))}`);

/** Song link → iTunes metadata + official preview. The original link is kept as externalUrl (shown, never played). */
async function resolveLink(raw: string, country: string) {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return [];
  }
  const keep = <T extends { externalUrl?: string }>(songs: T[]) => songs.map((s) => ({ ...s, externalUrl: raw }));

  // Apple Music / iTunes: track id in ?i= or the last path segment
  if (/(^|\.)apple\.com$/.test(url.hostname)) {
    const id = url.searchParams.get('i') ?? url.pathname.split('/').pop()?.replace(/\D/g, '');
    if (id) return keep((await itunes(`https://itunes.apple.com/lookup?id=${id}&entity=song&country=${country}`)).slice(0, 1));
  }

  // Spotify / YouTube: oEmbed gives the title, then search iTunes for it
  let oembed = '';
  if (/(^|\.)spotify\.com$/.test(url.hostname)) oembed = `https://open.spotify.com/oembed?url=${encodeURIComponent(raw)}`;
  if (/(^|\.)(youtube\.com|youtu\.be)$/.test(url.hostname)) oembed = `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(raw)}`;
  if (!oembed) return [];
  const r = await fetch(oembed);
  if (!r.ok) return [];
  const meta = (await r.json()) as { title?: string; author_name?: string };
  const title = (meta.title ?? '')
    .replace(/\((official|lyric|audio|video|music video|hd|4k)[^)]*\)/gi, '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/\s+-\s+topic$/i, '')
    .trim();
  const artist = url.hostname.includes('youtu') && !/ - /.test(title) ? (meta.author_name ?? '').replace(/\s*-\s*Topic$/i, '') : '';
  if (!title) return [];
  return keep(await search(`${artist} ${title}`.trim(), country));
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
