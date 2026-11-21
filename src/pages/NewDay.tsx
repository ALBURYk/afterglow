import { useState } from 'react';
import { buildDay } from '../analysis/pipeline';
import { searchSongs } from '../analysis/music';
import { STYLES } from '../system/styles';
import type { SongRef } from '../types';
import { LiquidGlass } from '../ui/glass/LiquidGlass';
import { Scene } from '../render/Scene';

type Result = Awaited<ReturnType<typeof buildDay>>;

// Working input form for phase 2; the step-by-step glass flow comes in phase 4.
export function NewDay() {
  const [text, setText] = useState('');
  const [photos, setPhotos] = useState<File[]>([]);
  const [query, setQuery] = useState('');
  const [songs, setSongs] = useState<SongRef[]>([]);
  const [song, setSong] = useState<SongRef | null>(null);
  const [songFile, setSongFile] = useState<File | undefined>();
  const [busy, setBusy] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);

  const search = async () => setSongs(await searchSongs(query));

  const pickFile = (f?: File) => {
    if (!f) return;
    setSongFile(f);
    setSong({ title: f.name.replace(/\.[^.]+$/, ''), artist: '', source: 'file' });
  };

  const canBuild = text.trim().length > 0 && photos.length > 0 && song && !busy;

  const build = async () => {
    if (!song) return;
    setResult(null);
    const r = await buildDay({ text, photos, song, songFile }, (s) => setBusy(s));
    setBusy(null);
    setResult(r);
  };

  return (
    <section className="space-y-8">
      <h1 className="font-display text-5xl">Каким был твой день?</h1>

      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={5}
        placeholder="Пара строк о дне: где были, с кем, что запомнилось…"
        className="w-full rounded-2xl border border-white/15 bg-white/5 p-4 text-lg outline-none focus:border-white/40"
      />

      <label className="block">
        <span className="text-sm opacity-60">Фото дня</span>
        <input type="file" accept="image/*" multiple onChange={(e) => setPhotos([...(e.target.files ?? [])])} className="mt-2 block text-sm" />
        {photos.length > 0 && <span className="text-sm opacity-60">выбрано: {photos.length}</span>}
      </label>

      <div className="space-y-3">
        <span className="text-sm opacity-60">Песня дня</span>
        <div className="flex gap-2">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && search()}
            placeholder="Исполнитель и название"
            className="flex-1 rounded-full border border-white/15 bg-white/5 px-4 py-2 outline-none focus:border-white/40"
          />
          <button onClick={search} className="rounded-full bg-white/15 px-5 py-2 hover:bg-white/25">Найти</button>
        </div>
        {songs.length > 0 && (
          <ul className="grid gap-2 sm:grid-cols-2">
            {songs.map((s) => (
              <li key={`${s.artist}-${s.title}-${s.previewUrl}`}>
                <button
                  onClick={() => { setSong(s); setSongFile(undefined); }}
                  className={`flex w-full items-center gap-3 rounded-xl p-2 text-left ${song === s ? 'bg-white/20' : 'bg-white/5 hover:bg-white/10'}`}
                >
                  {s.artworkUrl && <img src={s.artworkUrl} alt="" className="h-10 w-10 rounded" />}
                  <span className="text-sm">
                    {s.title}
                    <span className="block opacity-60">{s.artist} · {s.year} · {s.genre}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <label className="block text-sm opacity-60">
          или свой файл: <input type="file" accept="audio/*" onChange={(e) => pickFile(e.target.files?.[0])} />
        </label>
        {song && <p className="text-sm">Выбрано: {song.title} {song.artist && `— ${song.artist}`}</p>}
      </div>

      <button
        disabled={!canBuild}
        onClick={build}
        className="rounded-full bg-[#ece7df] px-8 py-3 font-medium text-black disabled:opacity-30"
      >
        {busy ? `Собираем… (${busy})` : 'Собрать воспоминание'}
      </button>

      {result && (
        <div className="grid items-start gap-8 md:grid-cols-[minmax(0,26rem)_1fr]">
        <Scene key={result.id} day={result} />
        <LiquidGlass className="space-y-4 p-6">
          <h2 className="font-display text-3xl">{result.title}</h2>
          <p className="font-hand text-2xl">{result.caption}</p>
          <div className="flex gap-2">
            {result.tokens.palette.map((c) => (
              <span key={c} title={c} className="h-10 w-10 rounded-full border border-white/20" style={{ background: c }} />
            ))}
          </div>
          <p>
            Режим: <b>{STYLES[result.tokens.style].name}</b> · {result.analysis.music.bpm} BPM ·{' '}
            {result.analysis.music.major ? 'мажор' : 'минор'} · энергия песни {result.analysis.music.energy.toFixed(2)}
            {!result.analysis.music.measured && ' (оценка по жанру)'}
          </p>
          <ul className="list-disc space-y-1 pl-5 text-sm opacity-80">
            {result.reasons.map((r) => <li key={r}>{r}</li>)}
          </ul>
          <pre className="overflow-x-auto text-xs opacity-60">{JSON.stringify(result.mood, null, 2)}</pre>
        </LiquidGlass>
        </div>
      )}
    </section>
  );
}
