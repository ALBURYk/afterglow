// Dev-only guided tour (/reel): plays every day of the diary one after another with explanations,
// so the team can screen-record a ≤3 min demo. Not routed in production builds.
import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useT, type Key } from '../i18n';
import { Scene } from '../render/Scene';
import { db } from '../store/db';
import { isComplete, localize, reasonsFor, withCurrentRules } from '../store/days';
import type { DayEntry } from '../types';

const TOTAL_SEC = 170; // whole tour ≈ 2:50
const INTRO_SEC = 9;
const OUTRO_SEC = 12;

type Slide = { kind: 'intro' } | { kind: 'day'; day: DayEntry; i: number } | { kind: 'outro' };

const fade = { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: 0.9 } };
const rise = (delay: number) => ({ initial: { opacity: 0, y: 14 }, animate: { opacity: 1, y: 0 }, transition: { delay, duration: 0.9, ease: [0.2, 0.7, 0.2, 1] as const } });

function Thumb({ blob, className }: { blob: Blob; className: string }) {
  const url = useMemo(() => URL.createObjectURL(blob), [blob]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  return <img src={url} alt="" className={className} />;
}

export function Reel() {
  const t = useT();
  const [days, setDays] = useState<DayEntry[]>([]);
  const [started, setStarted] = useState(false);
  const [idx, setIdx] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    void db.days.toArray().then((all) =>
      setDays(all.filter(isComplete).map(withCurrentRules).sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt)),
    );
  }, []);

  const slides: Slide[] = useMemo(() => [{ kind: 'intro' }, ...days.map((day, i) => ({ kind: 'day' as const, day: localize(day, t.lang), i })), { kind: 'outro' }], [days, t.lang]);
  const daySec = days.length ? Math.max(9, Math.min(18, (TOTAL_SEC - INTRO_SEC - OUTRO_SEC) / days.length)) : 12;
  const slide = slides[Math.min(idx, slides.length - 1)];
  const sec = slide.kind === 'intro' ? INTRO_SEC : slide.kind === 'outro' ? OUTRO_SEC : daySec;

  const go = useCallback((d: number) => setIdx((i) => Math.max(0, Math.min(slides.length - 1, i + d))), [slides.length]);

  // auto-advance
  useEffect(() => {
    if (!started || paused || idx >= slides.length - 1) return;
    const id = setTimeout(() => go(1), sec * 1000);
    return () => clearTimeout(id);
  }, [started, paused, idx, sec, slides.length, go]);

  // keys: space pause · arrows prev/next · R restart
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === ' ') setPaused((p) => !p);
      if (e.key === 'ArrowRight') go(1);
      if (e.key === 'ArrowLeft') go(-1);
      if (e.key.toLowerCase() === 'r') setIdx(0);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go]);

  if (!started)
    return (
      <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-6 bg-[var(--bg)] text-center">
        <p className="font-display text-6xl italic">Afterglow · demo tour</p>
        <p className="opacity-70">
          {days.length} days · ≈ {Math.round((INTRO_SEC + OUTRO_SEC + daySec * days.length) / 6) / 10} min · Space — pause, ← → — skip, R — restart
        </p>
        <button onClick={() => (document.documentElement.requestFullscreen?.().catch(() => undefined), setStarted(true))} className="rounded-full bg-amber-400/90 px-8 py-3 text-lg font-medium text-black">
          ▶ Start the tour
        </button>
        <p className="text-sm opacity-50">Start screen recording first, then press the button.</p>
      </div>
    );

  return (
    <div className="fixed inset-0 z-50 cursor-none overflow-hidden bg-[var(--bg)] text-fg">
      <AnimatePresence mode="wait">
        {slide.kind === 'intro' && (
          <motion.div key="intro" {...fade} className="flex h-full flex-col items-center justify-center px-10 text-center">
            <motion.p {...rise(0.2)} className="text-sm uppercase tracking-[0.35em] opacity-60">Plasma Core · Genesis Hackathon 2026 · ArtTech</motion.p>
            <motion.h1 {...rise(0.5)} className="mt-4 font-display text-[9rem] italic leading-none">Afterglow</motion.h1>
            <motion.p {...rise(1.1)} className="mt-4 font-display text-4xl opacity-85">a diary that remembers how a day felt</motion.p>
            <motion.div {...rise(2.2)} className="mt-14 flex items-center gap-6 text-2xl">
              {['✍️ a few lines', '📷 photos', '🎵 the song'].map((s) => (
                <span key={s} className="rounded-full bg-white/5 px-6 py-3 ring-1 ring-white/10">{s}</span>
              ))}
              <span className="text-amber-400">→</span>
              <span className="rounded-full bg-amber-400/15 px-6 py-3 text-amber-300 ring-1 ring-amber-300/30">a living memory</span>
            </motion.div>
            <motion.p {...rise(3.6)} className="mt-10 max-w-3xl text-xl leading-relaxed opacity-70">
              Photos keep how a day looked. Afterglow keeps how it felt: light, rhythm and the song of that day — by explainable rules, not by chance.
            </motion.p>
          </motion.div>
        )}

        {slide.kind === 'day' && <DaySlide key={slide.day.id} day={slide.day} i={slide.i} n={days.length} sec={daySec} paused={paused} />}

        {slide.kind === 'outro' && (
          <motion.div key="outro" {...fade} className="flex h-full flex-col items-center justify-center px-10 text-center">
            <motion.p {...rise(0.2)} className="text-sm uppercase tracking-[0.35em] opacity-60">the archive</motion.p>
            <motion.h2 {...rise(0.4)} className="mt-3 font-display text-6xl">Different days — one diary</motion.h2>
            <motion.div {...rise(1)} className="mt-10 flex max-w-[92vw] flex-wrap justify-center gap-3">
              {days.map((d) => (d.cover ?? d.photos[0]) && <Thumb key={d.id} blob={(d.cover ?? d.photos[0])!} className="h-44 w-[8.8rem] rounded-xl object-cover shadow-2xl ring-1 ring-white/10" />)}
            </motion.div>
            <motion.p {...rise(2.4)} className="mt-10 max-w-3xl text-lg opacity-70">
              Same 4:5 frame, grid, title font, date and handwritten caption every day. Mode, palette, rhythm, grain and voice change only by the rules.
            </motion.p>
            <motion.p {...rise(3.4)} className="mt-8 font-display text-7xl italic">Afterglow</motion.p>
            <motion.p {...rise(4)} className="mt-3 text-xl">afterglow-ruddy.vercel.app</motion.p>
            <motion.p {...rise(4.6)} className="mt-4 text-xs uppercase tracking-[0.3em] opacity-50">Made by PlasmaCore™</motion.p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* progress */}
      <div className="absolute inset-x-0 bottom-0 flex h-1 gap-1 px-1 pb-1">
        {slides.map((_, k) => (
          <div key={k} className="h-full flex-1 overflow-hidden rounded-full bg-white/10">
            {k < idx && <div className="h-full w-full bg-amber-300/70" />}
            {k === idx && (
              <motion.div key={`${idx}-${paused}`} className="h-full bg-amber-300/70" initial={{ width: '0%' }} animate={{ width: paused ? undefined : '100%' }} transition={{ duration: sec, ease: 'linear' }} />
            )}
          </div>
        ))}
      </div>
      {paused && <p className="absolute right-6 top-5 text-sm opacity-60">❚❚ paused</p>}
    </div>
  );
}

/** One day: the living scene on the left, a guide that explains it on the right. */
function DaySlide({ day, i, n, sec, paused }: { day: DayEntry; i: number; n: number; sec: number; paused: boolean }) {
  const t = useT();
  const reasons = useMemo(() => reasonsFor(day, t.lang).slice(0, 3), [day, t.lang]);
  const style = day.tokens.style;
  const m = day.analysis.music;
  const step = Math.max(1.1, (sec - 3) / 7); // spread the guide over the slide
  const date = new Date(`${day.date}T12:00:00`).toLocaleDateString(t.locale, { day: 'numeric', month: 'long', year: 'numeric' });
  const k = (key: string) => t(key as Key);

  return (
    <motion.div {...fade} className="grid h-full grid-cols-[auto_minmax(0,1fr)] items-center gap-14 px-[6vw]">
      <div className="h-[86vh] w-[calc(86vh*0.8)]">
        <Scene day={day} sound={!paused} musicVolume={0.85} />
      </div>
      <div className="max-w-2xl space-y-5">
        <motion.p {...rise(0.3)} className="text-sm uppercase tracking-[0.3em] opacity-60">
          Day {i + 1} / {n} · {date}
        </motion.p>
        <motion.h2 {...rise(0.6)} className="font-display text-5xl leading-tight">📁 {day.title}</motion.h2>

        <motion.div {...rise(step)} className="space-y-2">
          <p className="text-xs uppercase tracking-[0.3em] text-amber-300/80">what was written</p>
          <p className="line-clamp-3 font-display text-xl leading-snug opacity-85">“{day.text}”</p>
        </motion.div>

        <motion.div {...rise(step * 2)} className="flex items-center gap-4">
          <div className="flex gap-2">
            {day.photos.slice(0, 4).map((p, j) => (
              <Thumb key={j} blob={p} className="h-16 w-16 rounded-lg object-cover ring-1 ring-white/10" />
            ))}
          </div>
          <div className="min-w-0 text-sm">
            <p className="truncate">🎵 {day.song.title} — {day.song.artist}</p>
            <p className="truncate opacity-60">
              {[day.song.year, day.song.genre, `${Math.round(m.bpm)} BPM`, m.major ? 'major' : 'minor'].filter(Boolean).join(' · ')}
            </p>
          </div>
        </motion.div>

        <motion.div {...rise(step * 3)} className="rounded-2xl bg-white/5 p-4 ring-1 ring-white/10">
          <p className="text-xs uppercase tracking-[0.3em] text-amber-300/80">art mode</p>
          <p className="mt-1 font-display text-3xl">{k(`style.${style}.name`)}</p>
          <p className="text-sm opacity-70">{k(`style.${style}.technique`)}</p>
        </motion.div>

        <div className="space-y-2">
          <motion.p {...rise(step * 4)} className="text-xs uppercase tracking-[0.3em] text-amber-300/80">why it looks like this</motion.p>
          {reasons.map((r, j) => (
            <motion.p key={j} {...rise(step * (4.4 + j * 0.8))} className="text-base leading-snug opacity-85">→ {r}</motion.p>
          ))}
        </div>
      </div>
    </motion.div>
  );
}
