import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { isLink, previewSrc, resolveSongLink, searchSongs } from '../analysis/music';
import { buildDay } from '../analysis/pipeline';
import { requestAuth } from '../store/auth';
import { pushDay } from '../store/cloud';
import { saveDay } from '../store/db';
import { PLAN_LIMITS, QuotaError, refreshQuota, usePlan } from '../store/quota';
import { QuotaBadge } from '../ui/QuotaBadge';
import { SongSuggestions } from '../ui/SongSuggestions';
import type { DayEntry, SongRef } from '../types';
import { useT, type Key } from '../i18n';
import { GlassButton, LiquidGlass } from '../ui/glass/LiquidGlass';

const STEPS: Key[] = ['new.step.text', 'new.step.photos', 'new.step.song'];

const PHASE_KEY = (p: string) => `new.phase.${p}` as Key;

const today = () => new Date().toISOString().slice(0, 10);

const page = {
  initial: { opacity: 0, y: 24, filter: 'blur(8px)' },
  animate: { opacity: 1, y: 0, filter: 'blur(0px)' },
  exit: { opacity: 0, y: -16, filter: 'blur(8px)' },
  transition: { duration: 0.5, ease: [0.22, 1, 0.36, 1] as const },
};

export function NewDay() {
  const t = useT();
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [text, setText] = useState('');
  const [date, setDate] = useState(today());
  const [photos, setPhotos] = useState<File[]>([]);
  const [song, setSong] = useState<SongRef | null>(null);
  const [songFile, setSongFile] = useState<File | undefined>();
  const [phase, setPhase] = useState('text');
  const [built, setBuilt] = useState<DayEntry | null>(null);
  const [error, setError] = useState<string | null>(null);

  const build = async () => {
    if (!song) return;
    setStep(3);
    setError(null);
    setBuilt(null);
    const started = performance.now();
    try {
      const day = await buildDay({ text, photos, song, songFile, date }, setPhase);
      setPhase('save');
      setBuilt(day);
      await saveDay(day);
      void pushDay(day); // background: the diary follows the account to other devices
      // let the "assembling" moment breathe before opening the day
      const wait = Math.max(2200, 4200 - (performance.now() - started));
      setTimeout(() => navigate(`/day/${day.id}`, { state: { fresh: true } }), wait);
    } catch (e) {
      setStep(2);
      if (e instanceof QuotaError) {
        setError(t('new.error.quota'));
        void requestAuth('quota').then(() => refreshQuota());
        return;
      }
      console.warn('build: failed', (e as Error).message);
      setError(t('new.error.failed'));
    }
  };

  return (
    <section className={`mx-auto ${step === 2 ? 'max-w-4xl' : 'max-w-3xl'}`}>
      {step < 3 && (
        <ol className="mb-10 flex items-center gap-2 whitespace-nowrap text-[10px] uppercase tracking-[0.2em] sm:gap-3 sm:text-xs sm:tracking-[0.25em]">
          {STEPS.map((s, i) => (
            <li key={s} className="flex items-center gap-2 sm:gap-3">
              <button
                onClick={() => i < step && setStep(i)}
                className={`transition ${i === step ? 'opacity-100' : i < step ? 'opacity-60 hover:opacity-100' : 'opacity-25'}`}
              >
                {String(i + 1).padStart(2, '0')} · {t(s)}
              </button>
              {i < STEPS.length - 1 && <span className="h-px w-4 bg-fg/20 sm:w-8" />}
            </li>
          ))}
        </ol>
      )}

      <AnimatePresence mode="wait">
        {step === 0 && (
          <motion.div key="text" {...page} className="space-y-8">
            <h1 className="whitespace-pre-line font-display text-5xl leading-[1.02] sm:text-7xl">{t('new.title')}</h1>
            <textarea
              autoFocus
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={6}
              placeholder={t('new.placeholder')}
              className="w-full resize-none bg-transparent font-display text-2xl leading-snug outline-none placeholder:text-fg/25 sm:text-3xl"
            />
            <div className="flex flex-wrap items-center justify-between gap-4">
              <label className="text-sm opacity-60">
                {t('new.date')}{' '}
                <input type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value || today())} className="bg-transparent outline-none" />
              </label>
              <GlassButton disabled={text.trim().length < 10} onClick={() => setStep(1)}>{t('new.next')}</GlassButton>
            </div>
            <QuotaBadge />
          </motion.div>
        )}

        {step === 1 && (
          <motion.div key="photos" {...page} className="space-y-8">
            <h1 className="font-display text-5xl leading-[1.02] sm:text-6xl">{t('new.photos.title')}</h1>
            <PhotoDrop photos={photos} onChange={setPhotos} />
            <div className="flex justify-between">
              <button onClick={() => setStep(0)} className="opacity-60 hover:opacity-100">{t('new.back')}</button>
              <GlassButton disabled={!photos.length} onClick={() => setStep(2)}>{t('new.next')}</GlassButton>
            </div>
          </motion.div>
        )}

        {step === 2 && (
          <motion.div key="song" {...page} className="space-y-8">
            <h1 className="font-display text-5xl leading-[1.02] sm:text-6xl">{t('new.song.title')}</h1>
            <div className="grid items-start gap-6 md:grid-cols-[minmax(0,1fr)_17rem]">
              <SongPicker song={song} onPick={(s, f) => { setSong(s); setSongFile(f); }} />
              <SongSuggestions text={text} photos={photos} selected={song} onPick={(s) => { setSong(s); setSongFile(undefined); }} />
            </div>
            {error && <p className="text-sm text-red-300">{error}</p>}
            <QuotaBadge />
            <div className="flex justify-between">
              <button onClick={() => setStep(1)} className="opacity-60 hover:opacity-100">{t('new.back')}</button>
              <GlassButton disabled={!song} onClick={build} className="font-medium">{t('new.build')}</GlassButton>
            </div>
          </motion.div>
        )}

        {step === 3 && (
          <motion.div key="build" {...page} className="flex min-h-[60svh] flex-col items-center justify-center gap-10 text-center">
            <Assembling palette={built?.tokens.palette} />
            <AnimatePresence mode="wait">
              <motion.p key={phase} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 0.8, y: 0 }} exit={{ opacity: 0, y: -8 }} className="text-lg">
                {t(PHASE_KEY(phase))}…
              </motion.p>
            </AnimatePresence>
            {built && (
              <motion.h2 initial={{ opacity: 0, filter: 'blur(10px)' }} animate={{ opacity: 1, filter: 'blur(0px)' }} transition={{ duration: 1.2 }} className="font-display text-4xl italic sm:text-5xl">
                {built.title}
              </motion.h2>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

function PhotoDrop({ photos, onChange }: { photos: File[]; onChange: (f: File[]) => void }) {
  const t = useT();
  const MAX_PHOTOS = PLAN_LIMITS.photos[usePlan()];
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const urls = useMemo(() => photos.map((p) => URL.createObjectURL(p)), [photos]);
  useEffect(() => () => urls.forEach(URL.revokeObjectURL), [urls]);

  const add = (list: FileList | null) => {
    const imgs = [...(list ?? [])].filter((f) => f.type.startsWith('image/'));
    onChange([...photos, ...imgs].slice(0, MAX_PHOTOS));
  };

  return (
    <div className="space-y-4">
      <LiquidGlass
        as="button"
        interactive
        onClick={() => input.current?.click()}
        onDragOver={(e: React.DragEvent) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e: React.DragEvent) => { e.preventDefault(); setOver(false); add(e.dataTransfer.files); }}
        className={`flex h-48 w-full flex-col items-center justify-center gap-2 transition ${over ? 'scale-[1.01]' : ''}`}
        tint={over ? 'var(--glass-hi)' : undefined}
      >
        <span className="font-display text-2xl">{t('new.drop.title')}</span>
        <span className="text-sm opacity-60">{t('new.drop.hint', { n: MAX_PHOTOS })}</span>
      </LiquidGlass>
      <input ref={input} type="file" accept="image/*" multiple hidden onChange={(e) => { add(e.target.files); e.target.value = ''; }} />
      {urls.length > 0 && (
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
          {urls.map((u, i) => (
            <motion.div key={u} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="group relative aspect-[4/5] overflow-hidden rounded-xl">
              <img src={u} alt="" className="h-full w-full object-cover" />
              <button
                onClick={() => onChange(photos.filter((_, j) => j !== i))}
                className="absolute right-1 top-1 rounded-full bg-black/50 px-2 text-sm opacity-80 hover:opacity-100"
                aria-label={t('new.photo.remove')}
              >
                ×
              </button>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}

function SongPicker({ song, onPick }: { song: SongRef | null; onPick: (s: SongRef, file?: File) => void }) {
  const t = useT();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SongRef[]>([]);
  const [loading, setLoading] = useState(false);
  const [playing, setPlaying] = useState<string | null>(null);
  const audio = useRef<HTMLAudioElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const find = async () => {
    if (!query.trim()) return;
    setLoading(true);
    const r = isLink(query) ? await resolveSongLink(query) : await searchSongs(query);
    setResults(r);
    setLoading(false);
    if (isLink(query) && r[0]) onPick(r[0]);
  };

  const toggle = (s: SongRef) => {
    const src = previewSrc(s);
    const a = audio.current;
    if (!a || !src) return;
    if (playing === src) { a.pause(); setPlaying(null); return; }
    a.src = src;
    a.play().then(() => setPlaying(src)).catch(() => setPlaying(null));
  };

  useEffect(() => () => audio.current?.pause(), []);

  return (
    <div className="space-y-5">
      <LiquidGlass radius={999} depth={22} className="flex items-center gap-2 p-1.5 pl-5">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && find()}
          placeholder={t('new.song.placeholder')}
          className="min-w-0 flex-1 bg-transparent py-2 outline-none placeholder:text-fg/35"
        />
        <GlassButton onClick={find} className="shrink-0 px-5 py-2">{loading ? '…' : t('new.song.find')}</GlassButton>
      </LiquidGlass>

      {results.length > 0 && (
        <ul className="grid gap-2 sm:grid-cols-2">
          {results.map((s) => {
            const selected = song?.previewUrl === s.previewUrl && song?.title === s.title;
            const src = previewSrc(s);
            return (
              <li key={`${s.artist}-${s.title}-${s.previewUrl}`}>
                <LiquidGlass
                  radius={18}
                  depth={16}
                  interactive
                  tint={selected ? 'var(--glass-hi)' : undefined}
                  className="flex items-center gap-3 p-2"
                >
                  <button onClick={() => toggle(s)} className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg" aria-label={t('new.song.listen')}>
                    {s.artworkUrl && <img src={s.artworkUrl} alt="" className="h-full w-full object-cover" />}
                    <span className="absolute inset-0 grid place-items-center bg-black/30 text-lg">{playing === src ? '❚❚' : '▶'}</span>
                  </button>
                  <button onClick={() => onPick(s)} className="min-w-0 flex-1 text-left">
                    <span className="block truncate">{s.title}</span>
                    <span className="block truncate text-sm opacity-60">{s.artist} · {s.year ?? '—'} · {s.genre ?? ''}</span>
                  </button>
                  {selected && <span className="pr-2 text-sm">✓</span>}
                </LiquidGlass>
              </li>
            );
          })}
        </ul>
      )}

      <div className="flex flex-wrap items-center gap-3 text-sm opacity-70">
        <span>{t('new.song.file')}</span>
        <button onClick={() => fileInput.current?.click()} className="underline underline-offset-4">{t('new.song.choose')}</button>
        <input
          ref={fileInput}
          type="file"
          accept="audio/*"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onPick({ title: f.name.replace(/\.[^.]+$/, ''), artist: '', source: 'file' }, f);
          }}
        />
      </div>

      {song && (
        <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="font-display text-2xl italic">
          ♪ {song.title}{song.artist && ` — ${song.artist}`}
        </motion.p>
      )}
      <audio ref={audio} onEnded={() => setPlaying(null)} />
    </div>
  );
}

/** Breathing glass orb; the day's palette blooms inside once it is known. */
function Assembling({ palette }: { palette?: string[] }) {
  return (
    <div className="relative h-56 w-56">
      <motion.div
        className="absolute inset-0"
        animate={{ scale: [1, 1.06, 1] }}
        transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}
      >
        <LiquidGlass radius={999} depth={50} className="h-full w-full" />
      </motion.div>
      <div className="absolute inset-6 overflow-hidden rounded-full">
        {(palette ?? ['#ffffff22', '#ffffff11', '#ffffff18']).slice(0, 4).map((c, i) => (
          <motion.span
            key={`${c}-${i}`}
            className="absolute h-2/3 w-2/3 rounded-full blur-2xl"
            style={{ background: c, left: `${[5, 35, 15, 40][i]}%`, top: `${[10, 25, 45, 5][i]}%` }}
            initial={{ opacity: 0, scale: 0.4 }}
            animate={{ opacity: palette ? 0.85 : 0.4, scale: [0.9, 1.15, 0.9], rotate: [0, 40, 0] }}
            transition={{ opacity: { duration: 1.2, delay: i * 0.25 }, scale: { duration: 5 + i, repeat: Infinity }, rotate: { duration: 9 + i, repeat: Infinity } }}
          />
        ))}
      </div>
    </div>
  );
}
