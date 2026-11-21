import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { LANGS, setLang, useT } from '../i18n';
import { LiquidGlass } from './glass/LiquidGlass';

/** Language settings: English by default, 7 languages, remembered in this browser. */
export function LanguagePicker() {
  const t = useT();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);

  return (
    <div ref={box} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-label={t('nav.language')}
        aria-expanded={open}
        className="flex items-center gap-1 rounded-full px-2 py-2 uppercase opacity-70 transition hover:opacity-100 sm:gap-1.5 sm:px-3"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z" />
        </svg>
        {t.lang}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.97 }}
            transition={{ duration: 0.18 }}
            className="absolute right-0 top-[calc(100%+10px)] z-30 w-44"
          >
            <LiquidGlass radius={20} depth={18} tint="var(--glass-strong)" frost={18} className="p-1.5">
              <ul role="listbox" aria-label={t('nav.language')}>
                {LANGS.map((l) => (
                  <li key={l.code}>
                    <button
                      role="option"
                      aria-selected={l.code === t.lang}
                      onClick={() => {
                        setLang(l.code);
                        setOpen(false);
                      }}
                      className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm transition ${l.code === t.lang ? 'bg-fg/15' : 'hover:bg-fg/10'}`}
                    >
                      {l.name}
                      <span className="text-[10px] uppercase opacity-50">{l.code}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </LiquidGlass>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
