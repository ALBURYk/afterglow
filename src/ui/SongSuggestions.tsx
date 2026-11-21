import { motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { previewSrc } from '../analysis/music';
import { suggestSongs, type Suggestions } from '../analysis/suggest';
import { useT, type Key } from '../i18n';
import type { SongRef } from '../types';
import { LiquidGlass } from './glass/LiquidGlass';

const level = (x: number) => (x < 0.38 ? 'low' : x > 0.62 ? 'high' : 'mid');

type Props = { text: string; photos: Blob[]; selected: SongRef | null; onPick: (s: SongRef) => void };

/** «Afterglow for you» — songs picked from the text and the light of the photos. */
export function SongSuggestions({ text, photos, selected, onPick }: Props) {
  const t = useT();
  const [data, setData] = useState<Suggestions | null>(null);
  const [failed, setFailed] = useState(false);
  const [playing, setPlaying] = useState<string | null>(null);
  const audio = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    let alive = true;
    suggestSongs(text, photos)
      .then((d) => alive && setData(d))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [text, photos]);

  useEffect(() => () => audio.current?.pause(), []);

  const toggle = (s: SongRef) => {
    const src = previewSrc(s);
    const a = audio.current;
    if (!a || !src) return;
    if (playing === src) {
      a.pause();
      setPlaying(null);
      return;
    }
    a.src = src;
    a.play().then(() => setPlaying(src)).catch(() => setPlaying(null));
  };

  const k = (key: string, vars?: Record<string, string | number>) => t(key as Key, vars);

  return (
    <LiquidGlass radius={24} depth={22} className="space-y-4 p-5">
      <div>
        <p className="text-xs uppercase tracking-[0.25em] opacity-60">
          <span className="text-amber-500">✦</span> {k('suggest.title')}
        </p>
        {data && (
          <p className="mt-2 text-sm leading-snug opacity-75">
            {k('suggest.why', {
              v: k(`ex.v.${level(data.mood.valence)}`),
              e: k(`ex.e.${level(data.mood.energy)}`),
              style: k(`style.${data.style}.name`),
            })}
          </p>
        )}
      </div>

      {!data && !failed && <p className="animate-pulse text-sm opacity-60">{k('suggest.loading')}</p>}
      {failed && <p className="text-sm opacity-60">{k('suggest.empty')}</p>}

      <ul className="space-y-2">
        {data?.songs.map((s, i) => {
          const src = previewSrc(s);
          const isSel = selected?.title === s.title && selected?.artist === s.artist;
          return (
            <motion.li key={`${s.artist}-${s.title}`} initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.08 }}>
              <div className={`flex items-center gap-3 rounded-2xl p-1.5 transition ${isSel ? 'bg-fg/15' : 'hover:bg-fg/10'}`}>
                <button onClick={() => toggle(s)} className="relative h-11 w-11 shrink-0 overflow-hidden rounded-lg" aria-label={k('new.song.listen')}>
                  {s.artworkUrl && <img src={s.artworkUrl} alt="" className="h-full w-full object-cover" />}
                  <span className="absolute inset-0 grid place-items-center bg-black/30 text-sm text-white">{playing === src ? '❚❚' : '▶'}</span>
                </button>
                <button onClick={() => onPick(s)} className="min-w-0 flex-1 text-left">
                  <span className="block truncate text-sm">{s.title}</span>
                  <span className="block truncate text-xs opacity-60">{[s.artist, s.year].filter(Boolean).join(' · ')}</span>
                </button>
                {isSel && <span className="pr-2 text-sm">✓</span>}
              </div>
            </motion.li>
          );
        })}
      </ul>
      <audio ref={audio} onEnded={() => setPlaying(null)} />
    </LiquidGlass>
  );
}
