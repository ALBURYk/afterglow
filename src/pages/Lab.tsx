import { useEffect, useMemo, useState } from 'react';
import { Scene, type SceneDay } from '../render/Scene';
import { FIXTURES } from '../system/fixtures';
import { mergeMood } from '../system/mood';
import { deriveTokens } from '../system/rules';
import { STYLES } from '../system/styles';

const DEFAULT_PHOTOS = ['/demo/photos/park.png', '/demo/photos/office.png', '/demo/photos/beach.png'];

/** Dev stand: 5 contrasting days rendered on the same photos — they must look like one diary. */
export function Lab() {
  const [photos, setPhotos] = useState<Blob[]>([]);
  const [fps, setFps] = useState<Record<string, number>>({});
  const [solo, setSolo] = useState<string | null>(null);

  useEffect(() => {
    Promise.all(DEFAULT_PHOTOS.map((u) => fetch(u).then((r) => (r.ok ? r.blob() : null))))
      .then((b) => setPhotos(b.filter((x): x is Blob => !!x)))
      .catch(() => undefined);
  }, []);

  const days: SceneDay[] = useMemo(
    () =>
      FIXTURES.map((f) => {
        const mood = mergeMood(f.text, f.photo, f.music);
        const tokens = deriveTokens(mood, { photoPalette: f.photo.palette, songYear: f.song.year, songGenre: f.song.genre });
        return {
          id: f.id,
          date: '2026-11-21',
          title: f.text.title,
          caption: f.label === 'дождливое утро одному' ? 'капли на стекле и тишина' : `${f.label}, и всё это — мой день`,
          tokens,
          photos,
          song: { title: '', artist: '', source: 'itunes' },
        };
      }),
    [photos],
  );

  const shown = solo ? days.filter((d) => d.id === solo) : days;

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="font-display text-4xl">Лаборатория режимов</h1>
        <label className="text-sm opacity-70">
          свои фото: <input type="file" accept="image/*" multiple onChange={(e) => setPhotos([...(e.target.files ?? [])])} />
        </label>
      </div>
      {photos.length === 0 && <p className="opacity-60">Загрузи фото, чтобы увидеть сцены.</p>}
      <div className={solo ? 'mx-auto max-w-lg' : 'grid gap-6 sm:grid-cols-2 lg:grid-cols-3'}>
        {photos.length > 0 &&
          shown.map((d) => (
            <figure key={d.id} className="space-y-2">
              <Scene day={d} sound={false} onFps={(v) => setFps((s) => ({ ...s, [d.id]: Math.round(v) }))} />
              <figcaption className="flex justify-between text-sm opacity-70">
                <button onClick={() => setSolo(solo ? null : d.id)} className="underline-offset-4 hover:underline">
                  {STYLES[d.tokens.style].name} {solo ? '← все' : '→ крупно'}
                </button>
                <span>
                  {d.tokens.cutRateSec}s · {Math.round(d.tokens.pulseBpm)} bpm · {fps[d.id] ?? '…'} fps
                </span>
              </figcaption>
            </figure>
          ))}
      </div>
    </section>
  );
}
