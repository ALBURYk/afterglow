import { motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Scene } from '../render/Scene';
import { getDay } from '../store/db';
import type { DayEntry } from '../types';
import { LiquidGlass } from '../ui/glass/LiquidGlass';

// Day folder. Phase 5 adds «Почему так выглядит?», ZIP and voice.
export function Day() {
  const { id = '' } = useParams();
  const [day, setDay] = useState<DayEntry | null | undefined>(undefined);

  useEffect(() => {
    let alive = true;
    getDay(id)
      .then((d) => alive && setDay(d ?? null))
      .catch(() => alive && setDay(null));
    return () => {
      alive = false;
    };
  }, [id]);

  if (day === undefined) return null;
  if (day === null)
    return (
      <section className="space-y-4 text-center">
        <h1 className="font-display text-4xl">Этого дня нет в архиве</h1>
        <Link to="/" className="underline underline-offset-4 opacity-70">в архив</Link>
      </section>
    );

  return (
    <motion.section
      initial={{ opacity: 0, scale: 0.98, filter: 'blur(12px)' }}
      animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
      transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }}
      className="grid items-start gap-8 md:grid-cols-[minmax(0,28rem)_1fr]"
    >
      <Scene key={day.id} day={day} />
      <LiquidGlass className="space-y-5 p-6 sm:p-8">
        <p className="text-xs uppercase tracking-[0.25em] opacity-60">папка дня</p>
        <h1 className="font-display text-4xl leading-tight">{day.title}</h1>
        <p className="whitespace-pre-line font-display text-xl leading-relaxed opacity-85">{day.text}</p>
        <p className="text-sm opacity-70">
          ♪ {day.song.title}
          {day.song.artist && ` — ${day.song.artist}`}
          {day.song.externalUrl && (
            <>
              {' · '}
              <a href={day.song.externalUrl} target="_blank" rel="noreferrer" className="underline underline-offset-4">открыть песню</a>
            </>
          )}
        </p>
      </LiquidGlass>
    </motion.section>
  );
}
