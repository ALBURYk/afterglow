import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef } from 'react';
import { dismissGate, renderGoogleButton, useGate } from '../store/auth';
import { PLAN_LIMITS } from '../store/quota';
import { LiquidGlass } from './glass/LiquidGlass';
import { useT, type Key } from '../i18n';


/** Soft sign-in: never blocks — «continue without signing in» is always there. */
export function AuthGate() {
  const t = useT();
  const gate = useGate();
  const btn = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (gate && btn.current) void renderGoogleButton(btn.current);
  }, [gate]);

  const vars = { user: PLAN_LIMITS.memories.free, guest: PLAN_LIMITS.memories.guest };
  const copy = gate ? { title: t(`gate.${gate.reason}.title` as Key), text: t(`gate.${gate.reason}.text` as Key, vars) } : null;
  return (
    <AnimatePresence>
      {gate && copy && (
        <motion.div className="fixed inset-0 z-50 grid place-items-center bg-[var(--overlay)] p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <motion.div initial={{ y: 20, scale: 0.97 }} animate={{ y: 0, scale: 1 }} exit={{ y: 10, opacity: 0 }} className="w-full max-w-sm">
            <LiquidGlass radius={28} depth={34} tint="var(--glass-strong)" frost={20} className="space-y-5 p-7 text-center">
              <h2 className="font-display text-3xl">{copy.title}</h2>
              <p className="text-sm leading-relaxed opacity-75">{copy.text}</p>
              <div ref={btn} className="flex min-h-11 justify-center" />
              <button onClick={dismissGate} className="text-sm underline underline-offset-4 opacity-70 hover:opacity-100">
                {gate.reason === 'quota' || gate.reason === 'manual' ? t('gate.close') : t('gate.continue')}
              </button>
            </LiquidGlass>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
