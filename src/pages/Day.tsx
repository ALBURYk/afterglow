import { motion } from 'motion/react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { renderCover } from '../render/cover';
import { Scene } from '../render/Scene';
import { db, getDay } from '../store/db';
import { reasonsFor, tokensKey, withCurrentRules } from '../store/days';
import { downloadDayFolder, folderName } from '../store/zip';
import type { DayEntry } from '../types';
import { GlassButton, LiquidGlass } from '../ui/glass/LiquidGlass';
import { WhyPanel } from '../ui/WhyPanel';

const fmtDate = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

/** Day folder: the living memory + everything it was made of. */
export function Day() {
  const { id = '' } = useParams();
  const [day, setDay] = useState<DayEntry | null | undefined>(undefined);
  const [why, setWhy] = useState(false);
  const [zipping, setZipping] = useState(false);

  useEffect(() => {
    let alive = true;
    getDay(id)
      .then((d) => alive && setDay(d ? withCurrentRules(d) : null))
      .catch(() => alive && setDay(null));
    return () => {
      alive = false;
    };
  }, [id]);

  const reasons = useMemo(() => (day ? reasonsFor(day) : []), [day]);
  const photoUrls = useMemo(() => (day ? day.photos.map((p) => URL.createObjectURL(p)) : []), [day]);
  useEffect(() => () => photoUrls.forEach(URL.revokeObjectURL), [photoUrls]);

  if (day === undefined) return null;
  if (day === null)
    return (
      <section className="space-y-4 py-20 text-center">
        <h1 className="font-display text-4xl">Этого дня нет в архиве</h1>
        <Link to="/" className="underline underline-offset-4 opacity-70">в архив</Link>
      </section>
    );

  const download = async () => {
    setZipping(true);
    try {
      let d = day;
      if (!d.cover || d.coverKey !== tokensKey(d)) {
        const cover = await renderCover(d);
        if (cover) {
          d = { ...d, cover, coverKey: tokensKey(d) };
          await db.days.update(d.id, { cover, coverKey: d.coverKey });
        }
      }
      await downloadDayFolder(d, reasons);
    } finally {
      setZipping(false);
    }
  };

  return (
    <>
      <motion.section
        initial={{ opacity: 0, scale: 0.98, filter: 'blur(12px)' }}
        animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
        transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }}
        className="grid items-start gap-8 md:grid-cols-[minmax(0,28rem)_1fr]"
      >
        <div className="space-y-4">
          <Scene key={day.id} day={day} />
          <div className="flex flex-wrap gap-2">
            <GlassButton onClick={() => setWhy(true)} className="flex-1 whitespace-nowrap">Почему так выглядит?</GlassButton>
            <GlassButton onClick={download} disabled={zipping} className="flex-1 whitespace-nowrap">
              {zipping ? 'Складываю…' : 'Скачать папку'}
            </GlassButton>
          </div>
        </div>

        <LiquidGlass className="space-y-6 p-6 sm:p-8">
          <div>
            <p className="text-xs uppercase tracking-[0.25em] opacity-60">📁 {folderName(day)}</p>
            <h1 className="mt-3 font-display text-4xl leading-tight sm:text-5xl">{day.title}</h1>
            <p className="mt-2 text-sm opacity-60">{fmtDate(day.date)}</p>
          </div>

          <p className="whitespace-pre-line font-display text-xl leading-relaxed opacity-90">{day.text}</p>

          {photoUrls.length > 0 && (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {photoUrls.map((u) => (
                <img key={u} src={u} alt="" className="aspect-[4/5] w-full rounded-xl object-cover" />
              ))}
            </div>
          )}

          <LiquidGlass radius={20} depth={16} className="flex items-center gap-4 p-3">
            {day.song.artworkUrl ? (
              <img src={day.song.artworkUrl} alt="" className="h-14 w-14 rounded-lg object-cover" />
            ) : (
              <div className="grid h-14 w-14 place-items-center rounded-lg bg-white/10 text-xl">♪</div>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate">{day.song.title}</p>
              <p className="truncate text-sm opacity-60">
                {[day.song.artist, day.song.year, day.song.genre].filter(Boolean).join(' · ')}
              </p>
            </div>
            {day.song.externalUrl && (
              <a href={day.song.externalUrl} target="_blank" rel="noreferrer" className="shrink-0 pr-2 text-sm underline underline-offset-4 opacity-80">
                открыть
              </a>
            )}
          </LiquidGlass>
        </LiquidGlass>
      </motion.section>

      <WhyPanel day={day} reasons={reasons} open={why} onClose={() => setWhy(false)} />
    </>
  );
}
