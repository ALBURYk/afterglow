import { AnimatePresence, motion } from 'motion/react';
import { bpmFromTempo } from '../system/mood';
import { useT, type Key } from '../i18n';
import type { DayEntry } from '../types';
import { LiquidGlass } from './glass/LiquidGlass';

const AXES = ['valence', 'energy', 'warmth', 'intimacy', 'tempo'] as const;
const PALETTE_ROLES: Key[] = ['why.role.bg', 'why.role.photo', 'why.role.photo', 'why.role.photo', 'why.role.ink'];

type Props = { day: DayEntry; reasons: string[]; open: boolean; onClose: () => void };

/** «Why does it look like this?» — every visual decision traced back to the text, photo and song. */
export function WhyPanel({ day, reasons, open, onClose }: Props) {
  const t = useT();
  const s = day.tokens.style;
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
                  <p className="text-xs uppercase tracking-[0.25em] opacity-60">{t('why.kicker')}</p>
                  <h2 className="mt-2 font-display text-3xl">{t('why.mode', { name: t(`style.${s}.name`) })}</h2>
                  <p className="mt-1 text-sm opacity-70">{t(`style.${s}.technique`)} — {t(`style.${s}.why`)}</p>
                </div>
                <button onClick={onClose} className="text-2xl leading-none opacity-60 hover:opacity-100" aria-label={t('why.close')}>×</button>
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

              <h3 className="mt-8 text-xs uppercase tracking-[0.25em] opacity-60">{t('why.moodTitle')}</h3>
              <div className="mt-3 space-y-3">
                {AXES.map((a, i) => (
                  <div key={a} className="text-xs">
                    <div className="flex justify-between opacity-60">
                      <span>{t(`why.axis.${a}`).split('|')[0]}</span>
                      <span>{t(`why.axis.${a}`).split('|')[1]}</span>
                    </div>
                    <div className="relative mt-1 h-1.5 rounded-full bg-white/10">
                      <motion.span
                        className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full"
                        style={{ background: day.tokens.palette[1 + (i % 3)], boxShadow: '0 0 12px currentColor' }}
                        initial={{ left: '50%' }}
                        animate={{ left: `${Math.round(day.mood[a] * 100)}%` }}
                        transition={{ delay: 0.3 + i * 0.05, type: 'spring', stiffness: 120, damping: 18 }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <h3 className="mt-8 text-xs uppercase tracking-[0.25em] opacity-60">{t('why.paletteTitle')}</h3>
              <div className="mt-3 flex gap-2">
                {day.tokens.palette.map((c, i) => (
                  <div key={`${c}-${i}`} className="flex-1 text-center text-[10px] opacity-80">
                    <div className="mb-1 aspect-square rounded-xl border border-white/15" style={{ background: c }} />
                    {t(PALETTE_ROLES[i])}
                  </div>
                ))}
              </div>
              <div className="mt-3 flex gap-1.5">
                {day.analysis.photo.palette.slice(0, 6).map((c) => (
                  <span key={c} className="h-3 flex-1 rounded-full" style={{ background: c }} title={t('why.photoColor')} />
                ))}
              </div>

              <h3 className="mt-8 text-xs uppercase tracking-[0.25em] opacity-60">{t('why.song')}</h3>
              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                <dt className="opacity-60">{t('why.tempo')}</dt>
                <dd>{m.bpm || bpmFromTempo(day.mood.tempo)} BPM{!m.measured && ` ${t('why.estimate')}`}</dd>
                <dt className="opacity-60">{t('why.key')}</dt>
                <dd>{m.major ? t('why.major') : t('why.minor')}</dd>
                <dt className="opacity-60">{t('why.energy')}</dt>
                <dd>{Math.round(m.energy * 100)}%</dd>
                <dt className="opacity-60">{t('why.cut')}</dt>
                <dd>{t('why.every', { s: day.tokens.cutRateSec })}</dd>
                <dt className="opacity-60">{t('why.air')}</dt>
                <dd>{Math.round(day.tokens.airiness * 100)}%</dd>
                <dt className="opacity-60">{t('why.saturation')}</dt>
                <dd>{Math.round(day.tokens.saturation * 100)}%</dd>
              </dl>
              <p className="mt-6 text-xs opacity-50">
                {t('why.disclaimer')}
              </p>
            </LiquidGlass>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
