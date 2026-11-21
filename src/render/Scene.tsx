import { motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { previewSrc } from '../analysis/music';
import type { CaptionFont, DayEntry } from '../types';
import { loadPhoto, SceneEngine } from './engine';

export type SceneDay = Pick<DayEntry, 'id' | 'date' | 'title' | 'caption' | 'tokens' | 'photos' | 'song' | 'songFile'>;

const CAPTION_FONT: Record<CaptionFont, string> = {
  caveat: "'Caveat', cursive",
  marck: "'Marck Script', cursive",
  amatic: "'Amatic SC', cursive",
  neucha: "'Neucha', cursive",
};
const CAPTION_SIZE: Record<CaptionFont, number> = { caveat: 1, marck: 0.9, amatic: 1.15, neucha: 0.85 };

const fmtDate = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });

type Props = {
  day: SceneDay;
  /** play the song when the scene opens */
  sound?: boolean;
  onEngine?: (engine: SceneEngine, audio: HTMLAudioElement | null) => void;
  onFps?: (fps: number) => void;
  /** song volume 0..1 — lowered while the voice-over speaks (ducking) */
  musicVolume?: number;
  className?: string;
};

/** The constant 4:5 frame: date top-left, folder title, shader layer, handwritten caption at the bottom. */
export function Scene({ day, sound = true, onEngine, onFps, musicVolume = 0.9, className = '' }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [ready, setReady] = useState(false);
  const [needsTap, setNeedsTap] = useState(false);
  const { tokens } = day;
  const [bg, , , , ink] = tokens.palette;

  const audioUrl = useMemo(() => {
    if (day.songFile) return URL.createObjectURL(day.songFile);
    return previewSrc(day.song);
  }, [day.songFile, day.song]);

  useEffect(() => () => {
    if (audioUrl?.startsWith('blob:')) URL.revokeObjectURL(audioUrl);
  }, [audioUrl]);

  // WebGL engine
  useEffect(() => {
    let engine: SceneEngine | null = null;
    let cancelled = false;
    (async () => {
      const photos = await Promise.all(day.photos.slice(0, 8).map(loadPhoto));
      if (cancelled || !host.current) return;
      engine = new SceneEngine({ container: host.current, dayId: day.id, tokens, photos, audio: () => audioRef.current });
      if (onFps) engine.onFrame = onFps;
      onEngine?.(engine, audioRef.current);
      setReady(true);
    })().catch((e) => console.warn('scene: init failed', (e as Error).message));
    return () => {
      cancelled = true;
      engine?.destroy();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day.id, day.photos, tokens]);

  // song plays when the scene opens (browsers may require a tap)
  useEffect(() => {
    const a = audioRef.current;
    if (!a || !sound || !audioUrl) return;
    a.volume = musicVolume;
    a.play().then(() => setNeedsTap(false)).catch(() => setNeedsTap(true));
    return () => a.pause();
  }, [audioUrl, sound]);

  // ducking: glide the song volume; a change of volume (a user action) is also a chance to start the song
  useEffect(() => {
    const a = audioRef.current;
    if (!a || !sound) return;
    if (a.paused) a.play().then(() => setNeedsTap(false)).catch(() => undefined);
    const from = a.volume;
    const t0 = performance.now();
    let raf = 0;
    const step = () => {
      const k = Math.min(1, (performance.now() - t0) / 450);
      a.volume = from + (musicVolume - from) * k;
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [musicVolume, sound]);

  const startSound = () => {
    audioRef.current?.play().then(() => setNeedsTap(false)).catch(() => undefined);
  };

  // caption speed follows the song: faster songs write faster
  const charDelay = Math.min(0.09, Math.max(0.03, 30 / (tokens.pulseBpm * 12)));
  const chars = [...(day.caption || '')];
  // keep the caption inside its band: long lines get a smaller hand
  const captionScale = CAPTION_SIZE[tokens.captionFont] * (chars.length > 34 ? Math.max(0.74, 34 / chars.length) : 1);

  return (
    <div
      className={`relative aspect-[4/5] w-full overflow-hidden [container-type:inline-size] shadow-[0_30px_80px_-20px_rgba(0,0,0,0.6)] ${className}`}
      style={{ background: bg, color: ink }}
    >
      <div ref={host} className="absolute inset-0" />

      {/* constant layout: date + title (top-left), caption (bottom) */}
      <div className="pointer-events-none absolute inset-x-[6%] top-[3.2%]">
        <div className="uppercase tracking-[0.25em] opacity-70" style={{ fontSize: 'min(2.4cqw, 13px)' }}>
          {fmtDate(day.date)}
        </div>
        <div className="font-display italic leading-tight" style={{ fontSize: 'min(5.2cqw, 30px)' }}>
          {day.title}
        </div>
      </div>

      <div
        className="pointer-events-none absolute inset-x-[6%] bottom-[3%] leading-[1.05]"
        style={{ fontFamily: CAPTION_FONT[tokens.captionFont], fontSize: `min(${6.2 * captionScale}cqw, ${38 * captionScale}px)` }}
      >
        {ready &&
          chars.map((ch, i) => (
            <motion.span
              key={`${day.id}-${i}`}
              initial={{ opacity: 0, y: 4, filter: 'blur(3px)' }}
              animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
              transition={{ delay: 1.2 + i * charDelay, duration: 0.35, ease: 'easeOut' }}
            >
              {ch}
            </motion.span>
          ))}
      </div>

      {audioUrl && <audio ref={audioRef} src={audioUrl} loop preload="auto" />}

      {needsTap && sound && (
        <button
          onClick={startSound}
          className="absolute right-[4%] top-[3%] rounded-full border border-white/30 bg-black/30 px-3 py-1 text-xs text-white backdrop-blur-md"
        >
          ▶ включить песню
        </button>
      )}
    </div>
  );
}
