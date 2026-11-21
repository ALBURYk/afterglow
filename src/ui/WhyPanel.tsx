import { AnimatePresence, motion } from 'motion/react';
import { bpmFromTempo } from '../system/mood';
import { STYLES } from '../system/styles';
import type { DayEntry } from '../types';
import { LiquidGlass } from './glass/LiquidGlass';

const AXES: { key: 'valence' | 'energy' | 'warmth' | 'intimacy' | 'tempo'; left: string; right: string }[] = [
  { key: 'valence', left: 'тяжело', right: 'светло' },
  { key: 'energy', left: 'тихо', right: 'насыщенно' },
  { key: 'warmth', left: 'холодно', right: 'тепло' },
  { key: 'intimacy', left: 'наедине', right: 'с близкими' },
  { key: 'tempo', left: 'медленно', right: 'быстро' },
];

const PALETTE_ROLES = ['фон', 'цвет фото', 'цвет фото', 'цвет фото', 'чернила'];

type Props = { day: DayEntry; reasons: string[]; open: boolean; onClose: () => void };

/** «Почему так выглядит?» — every visual decision traced back to the text, photo and song. */
export function WhyPanel({ day, reasons, open, onClose }: Props) {
  const style = STYLES[day.tokens.style];
  const m = day.analysis.music;
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div className="fixed inset-0 z-30 bg-black/40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.aside
            className="fixed inset-y-2 right-2 z-40 w-[calc(100%-1rem)] sm:inset-y-4 sm:right-4 sm:w-[28rem]"
            initial={{ x: '110%' }}
            animate={{ x: 0 }}
            exit={{ x: '110%' }}
            transition={{ type: 'spring', stiffness: 260, damping: 32 }}
          >
            <LiquidGlass radius={28} depth={30} tint="rgba(16,14,20,0.72)" frost={22} className="h-full overflow-y-auto p-6 sm:p-7">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs uppercase tracking-[0.25em] opacity-60">почему так выглядит</p>
                  <h2 className="mt-2 font-display text-3xl">Режим «{style.name}»</h2>
                  <p className="mt-1 text-sm opacity-70">{style.technique} — {style.why}</p>
                </div>
                <button onClick={onClose} className="text-2xl leading-none opacity-60 hover:opacity-100" aria-label="Закрыть">×</button>
              </div>

              <ol className="mt-6 space-y-3">
                {reasons.map((r, i) => {
                  const [cause, effect] = r.split('→');
                  return (
                    <motion.li
                      key={r}
                      initial={{ opacity: 0, x: 16 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.15 + i * 0.07 }}
                      className="rounded-2xl bg-white/5 p-3 text-sm leading-snug"
                    >
                      <span className="opacity-70">{cause.trim()}</span>
                      {effect && (
                        <>
                          <span className="mx-1.5 opacity-50">→</span>
                          <span>{effect.trim()}</span>
                        </>
                      )}
                    </motion.li>
                  );
                })}
              </ol>

              <h3 className="mt-8 text-xs uppercase tracking-[0.25em] opacity-60">настроение дня</h3>
              <div className="mt-3 space-y-3">
                {AXES.map((a, i) => (
                  <div key={a.key} className="text-xs">
                    <div className="flex justify-between opacity-60">
                      <span>{a.left}</span>
                      <span>{a.right}</span>
                    </div>
                    <div className="relative mt-1 h-1.5 rounded-full bg-white/10">
                      <motion.span
                        className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full"
                        style={{ background: day.tokens.palette[1 + (i % 3)], boxShadow: '0 0 12px currentColor' }}
                        initial={{ left: '50%' }}
                        animate={{ left: `${Math.round(day.mood[a.key] * 100)}%` }}
                        transition={{ delay: 0.3 + i * 0.05, type: 'spring', stiffness: 120, damping: 18 }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <h3 className="mt-8 text-xs uppercase tracking-[0.25em] opacity-60">палитра — из фото, сдвинута правилами</h3>
              <div className="mt-3 flex gap-2">
                {day.tokens.palette.map((c, i) => (
                  <div key={`${c}-${i}`} className="flex-1 text-center text-[10px] opacity-80">
                    <div className="mb-1 aspect-square rounded-xl border border-white/15" style={{ background: c }} />
                    {PALETTE_ROLES[i]}
                  </div>
                ))}
              </div>
              <div className="mt-3 flex gap-1.5">
                {day.analysis.photo.palette.slice(0, 6).map((c) => (
                  <span key={c} className="h-3 flex-1 rounded-full" style={{ background: c }} title="исходный цвет фото" />
                ))}
              </div>

              <h3 className="mt-8 text-xs uppercase tracking-[0.25em] opacity-60">песня</h3>
              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                <dt className="opacity-60">темп</dt>
                <dd>{m.bpm || bpmFromTempo(day.mood.tempo)} BPM{!m.measured && ' (оценка)'}</dd>
                <dt className="opacity-60">лад</dt>
                <dd>{m.major ? 'мажор' : 'минор'}</dd>
                <dt className="opacity-60">энергия</dt>
                <dd>{Math.round(m.energy * 100)}%</dd>
                <dt className="opacity-60">смена кадров</dt>
                <dd>раз в {day.tokens.cutRateSec} с</dd>
                <dt className="opacity-60">воздух</dt>
                <dd>{Math.round(day.tokens.airiness * 100)}%</dd>
                <dt className="opacity-60">насыщенность</dt>
                <dd>{Math.round(day.tokens.saturation * 100)}%</dd>
              </dl>
              <p className="mt-6 text-xs opacity-50">
                Это не диагностика эмоций, а художественное прочтение дня: правила одинаковы для всех дней, поэтому архив выглядит как один дневник.
              </p>
            </LiquidGlass>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
