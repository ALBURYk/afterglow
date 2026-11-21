import { motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { previewSrc } from '../analysis/music';
import type { DayEntry } from '../types';
import { loadPhoto, SceneEngine } from './engine';
import { useT } from '../i18n';
import { usePlan } from '../store/quota';
import { CAPTION_FONT, CAPTION_START, captionCharDelay, captionScale as captionScaleFor, fmtSceneDate as fmtDate } from './layout';

export type SceneDay = Pick<DayEntry, 'id' | 'date' | 'title' | 'caption' | 'tokens' | 'photos' | 'song' | 'songFile'>;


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
  const t = useT();
  const pro = usePlan() === 'pro';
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
      const photos = await Promise.all(day.photos.slice(0, 12).map(loadPhoto));
      if (cancelled || !host.current) return;
      engine = new SceneEngine({ container: host.current, dayId: day.id, tokens, photos, pro, audio: () => audioRef.current });
      if (onFps) engine.onFrame = onFps;
      onEngine?.(engine, audioRef.current);
      setReady(true);
    })().catch((e) => console.warn('scene: init failed', (e as Error).message));
    return () => {
      cancelled = true;
      engine?.destroy();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day.id, day.photos, tokens, pro]);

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
  const charDelay = captionCharDelay(tokens);
  const chars = [...(day.caption || '')];
  // keep the caption inside its band: long lines get a smaller hand
  const captionScale = captionScaleFor(tokens, chars.length);

  return (
    <div
      className={`relative aspect-[4/5] w-full overflow-hidden [container-type:inline-size] shadow-[0_30px_80px_-20px_rgba(0,0,0,0.6)] ${className}`}
      style={{ background: bg, color: ink }}
    >
      <div ref={host} className="absolute inset-0" />

      {/* constant layout: date + title (top-left), caption (bottom) */}
      <div className="pointer-events-none absolute inset-x-[6%] top-[3.2%]">
        <div className="uppercase tracking-[0.25em] opacity-70" style={{ fontSize: 'min(2.4cqw, 13px)' }}>
          {fmtDate(day.date, t.locale)}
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
              transition={{ delay: CAPTION_START + i * charDelay, duration: 0.35, ease: 'easeOut' }}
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
          {t('scene.play')}
        </button>
      )}
    </div>
  );
}
