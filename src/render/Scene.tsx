import type { DayEntry } from '../types';

/** Constant 4:5 frame + shader layer + caption + date. Phase 3. */
export function Scene({ day }: { day: DayEntry }) {
  return (
    <div className="relative aspect-[4/5] w-full max-w-md bg-neutral-900 text-neutral-200">
      <span className="absolute left-4 top-4 text-xs tracking-widest">{day.date}</span>
    </div>
  );
}
