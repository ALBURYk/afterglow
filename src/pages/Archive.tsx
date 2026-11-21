import { motion } from 'motion/react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { renderCover } from '../render/cover';
import { db } from '../store/db';
import { isComplete, localize, withCurrentRules, tokensKey } from '../store/days';
import { ensureDemoDays } from '../store/demo';
import { SYNC_EVENT } from '../store/cloud';
import { deleteDay } from '../store/remove';
import { ConfirmDelete } from '../ui/ConfirmDelete';
import type { DayEntry } from '../types';
import { GlassButton, LiquidGlass } from '../ui/glass/LiquidGlass';
import { useT } from '../i18n';

const monthKey = (iso: string) => iso.slice(0, 7);
const monthLabel = (key: string, locale: string) =>
  new Date(`${key}-15T12:00:00`).toLocaleDateString(locale, { month: 'long', year: 'numeric' }).replace(' г.', '');
const fmtDate = (iso: string, locale: string) => new Date(`${iso}T12:00:00`).toLocaleDateString(locale, { day: 'numeric', month: 'long' });

function useDays() {
  const [days, setDays] = useState<DayEntry[] | null>(null);
  const [rev, setRev] = useState(0);
  useEffect(() => {
    const bump = () => setRev((r) => r + 1);
    window.addEventListener(SYNC_EVENT, bump);
    return () => window.removeEventListener(SYNC_EVENT, bump);
  }, []);
  const [covers, setCovers] = useState<Record<string, string>>({});

  useEffect(() => {
    let alive = true;
    const urls: string[] = [];
    const show = (id: string, blob: Blob) => {
      const u = URL.createObjectURL(blob);
      urls.push(u);
      if (alive) setCovers((c) => ({ ...c, [id]: u }));
    };

    (async () => {
      await ensureDemoDays();
      const all = (await db.days.toArray()).filter(isComplete).map(withCurrentRules).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
      if (!alive) return;
      setDays(all);
      // covers: reuse when rendered with the same tokens, otherwise render one by one
      for (const d of all) if (d.cover && d.coverKey === tokensKey(d)) show(d.id, d.cover);
      for (const d of all) {
        if (!alive) return;
        if (d.cover && d.coverKey === tokensKey(d)) continue;
        const cover = await renderCover(d);
        if (!cover) continue;
        await db.days.update(d.id, { cover, coverKey: tokensKey(d) });
        show(d.id, cover);
      }
    })().catch((e) => console.warn('archive: load failed', (e as Error).message));

    return () => {
      alive = false;
      urls.forEach(URL.revokeObjectURL);
    };
  }, [rev]);

  return { days, covers };
}

export function Archive() {
  const t = useT();
  const navigate = useNavigate();
  const { days, covers } = useDays();
  const [query, setQuery] = useState('');
  const [month, setMonth] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<DayEntry | null>(null);

  const view = useMemo(() => (days ?? []).map((d) => localize(d, t.lang)), [days, t.lang]);
  const months = useMemo(() => [...new Set(view.map((d) => monthKey(d.date)))], [view]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return view.filter((d) => {
      if (month && monthKey(d.date) !== month) return false;
      if (!q) return true;
      return [d.title, d.text, d.caption, ...d.analysis.text.places, ...d.analysis.text.keyDetails].join(' ').toLowerCase().includes(q);
    });
  }, [view, query, month]);

  return (
    <section className="space-y-10">
      <header className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <h1 className="font-display text-5xl sm:text-6xl">{t('archive.title')}</h1>
          <p className="mt-2 opacity-60">{days ? t('archive.count', { n: days.length }) : t('archive.opening')}</p>
        </div>
        <GlassButton onClick={() => navigate('/')}>{t('archive.write')}</GlassButton>
      </header>

      {days && days.length > 0 && (
        <div className="space-y-4">
          <LiquidGlass radius={999} depth={22} className="flex items-center gap-3 px-5 py-2.5">
            <span className="opacity-50">⌕</span>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('archive.search')}
              className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-fg/35"
            />
          </LiquidGlass>
          {months.length > 1 && (
            <div className="flex flex-wrap gap-2 text-sm">
              {[null, ...months].map((m) => (
                <button
                  key={m ?? 'all'}
                  onClick={() => setMonth(m)}
                  className={`rounded-full px-4 py-1.5 transition ${month === m ? 'bg-fg/20' : 'bg-fg/5 opacity-70 hover:opacity-100'}`}
                >
                  {m ? monthLabel(m, t.locale) : t('archive.allMonths')}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {days && days.length === 0 && (
        <p className="py-20 text-center font-display text-2xl opacity-70">{t('archive.empty')}</p>
      )}

      <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:gap-x-6 md:grid-cols-3">
        {shown.map((d, i) => (
          <motion.div
            key={d.id}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: Math.min(i, 8) * 0.06, duration: 0.5 }}
          >
            <Link to={`/day/${d.id}`} className="group block space-y-3">
              <div
                className="relative aspect-[4/5] overflow-hidden shadow-[var(--card-shadow)] transition duration-500 group-hover:-translate-y-1"
                style={{ background: d.tokens.palette[0], color: d.tokens.palette[4] }}
              >
                <button
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setToDelete(d);
                  }}
                  aria-label={t('delete.title')}
                  title={t('delete.title')}
                  className="absolute right-2 top-2 z-10 grid h-8 w-8 place-items-center rounded-full bg-black/40 text-white opacity-100 backdrop-blur-md transition hover:bg-red-500/80 sm:opacity-0 sm:group-hover:opacity-100"
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>
                </button>
                {covers[d.id] ? (
                  <motion.img initial={{ opacity: 0 }} animate={{ opacity: 1 }} src={covers[d.id]} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
                ) : (
                  <div className="absolute inset-0 animate-pulse" style={{ background: `linear-gradient(160deg, ${d.tokens.palette.slice(1, 4).join(', ')})`, opacity: 0.35 }} />
                )}
                {/* constant frame elements, same as in the scene */}
                <div className="absolute inset-x-[6%] top-[3.5%] text-[clamp(8px,1.1vw,11px)] uppercase tracking-[0.25em] opacity-70">{fmtDate(d.date, t.locale)}</div>
              </div>
              <div>
                <h2 className="font-display text-xl leading-tight sm:text-2xl">{d.title}</h2>
                <p className="mt-1 text-xs uppercase tracking-[0.2em] opacity-50">
                  {t(`style.${d.tokens.style}.name`)} · {d.song.title}
                </p>
              </div>
            </Link>
          </motion.div>
        ))}
      </div>

      {days && days.length > 0 && shown.length === 0 && <p className="text-center opacity-60">{t('archive.notFound')}</p>}
      <ConfirmDelete
        title={toDelete?.title ?? null}
        onCancel={() => setToDelete(null)}
        onConfirm={async () => {
          if (!toDelete) return;
          await deleteDay(toDelete);
          setToDelete(null);
          window.dispatchEvent(new Event(SYNC_EVENT)); // reload the list
        }}
      />
    </section>
  );
}

