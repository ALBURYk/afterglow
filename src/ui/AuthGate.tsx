import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef } from 'react';
import { dismissGate, renderGoogleButton, useGate, type GateReason } from '../store/auth';
import { LIMIT_GUEST, LIMIT_USER } from './QuotaBadge';
import { LiquidGlass } from './glass/LiquidGlass';

const COPY: Record<GateReason, { title: string; text: string }> = {
  saved: { title: 'Сохрани свой дневник', text: 'Этот день уже в папке. Войди через Google — дневник станет твоим, а новых воспоминаний будет больше.' },
  archive: { title: 'Архив твоих дней', text: 'Войди через Google, чтобы архив был твоим. Можно и без входа — дни хранятся в этом браузере.' },
  download: { title: 'Папка дня', text: 'Войди через Google, чтобы сохранить папку за собой. Скачать можно и без входа.' },
  quota: { title: 'На сегодня всё', text: `Бесплатные воспоминания на сегодня закончились. С входом через Google — ${LIMIT_USER} в день вместо ${LIMIT_GUEST}.` },
  manual: { title: 'Вход', text: `С Google-аккаунтом дневник твой, а воспоминаний — ${LIMIT_USER} в день.` },
};

/** Soft sign-in: never blocks — «Продолжить без входа» is always there. */
export function AuthGate() {
  const gate = useGate();
  const btn = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (gate && btn.current) void renderGoogleButton(btn.current);
  }, [gate]);

  const copy = gate ? COPY[gate.reason] : null;
  return (
    <AnimatePresence>
      {gate && copy && (
        <motion.div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <motion.div initial={{ y: 20, scale: 0.97 }} animate={{ y: 0, scale: 1 }} exit={{ y: 10, opacity: 0 }} className="w-full max-w-sm">
            <LiquidGlass radius={28} depth={34} tint="rgba(16,14,20,0.7)" frost={20} className="space-y-5 p-7 text-center">
              <h2 className="font-display text-3xl">{copy.title}</h2>
              <p className="text-sm leading-relaxed opacity-75">{copy.text}</p>
              <div ref={btn} className="flex min-h-11 justify-center" />
              <button onClick={dismissGate} className="text-sm underline underline-offset-4 opacity-70 hover:opacity-100">
                {gate.reason === 'quota' || gate.reason === 'manual' ? 'Закрыть' : 'Продолжить без входа'}
              </button>
            </LiquidGlass>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
