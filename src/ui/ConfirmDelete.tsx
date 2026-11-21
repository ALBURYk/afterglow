import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { useT } from '../i18n';
import { LiquidGlass } from './glass/LiquidGlass';

type Props = { title: string | null; onCancel: () => void; onConfirm: () => Promise<void> };

/** «Delete this day?» — the only irreversible action in the diary, so it always asks first. */
export function ConfirmDelete({ title, onCancel, onConfirm }: Props) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const confirm = async () => {
    setBusy(true);
    try {
      await onConfirm();
    } finally {
      setBusy(false);
    }
  };
  return (
    <AnimatePresence>
      {title !== null && (
        <motion.div
          className="fixed inset-0 z-50 grid place-items-center bg-[var(--overlay)] p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => !busy && onCancel()}
        >
          <motion.div initial={{ y: 16, scale: 0.97 }} animate={{ y: 0, scale: 1 }} className="w-full max-w-sm" onClick={(e) => e.stopPropagation()}>
            <LiquidGlass radius={28} depth={30} tint="var(--glass-strong)" frost={20} className="space-y-5 p-7 text-center">
              <h2 className="font-display text-3xl">{t('delete.title')}</h2>
              <p className="text-sm leading-relaxed opacity-80">{t('delete.text', { title })}</p>
              <div className="flex justify-center gap-3">
                <button onClick={onCancel} disabled={busy} className="rounded-full px-5 py-2.5 opacity-80 hover:opacity-100">
                  {t('delete.no')}
                </button>
                <button onClick={confirm} disabled={busy} className="rounded-full bg-red-500/85 px-5 py-2.5 font-medium text-white transition hover:bg-red-500 disabled:opacity-50">
                  {busy ? '…' : t('delete.yes')}
                </button>
              </div>
            </LiquidGlass>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
