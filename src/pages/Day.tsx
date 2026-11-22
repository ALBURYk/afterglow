import { motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { deleteDay } from '../store/remove';
import { SYNC_EVENT } from '../store/cloud';
import { ConfirmDelete } from '../ui/ConfirmDelete';
import { requestAuth } from '../store/auth';
import { PLAN_LIMITS, usePlan } from '../store/quota';
import { browserSpeak, getVoice, speechText } from '../analysis/voice';
import { renderCover } from '../render/cover';
import type { SceneEngine } from '../render/engine';
import { recordScene } from '../render/recorder';
import { Scene } from '../render/Scene';
import { db, getDay } from '../store/db';
import { isComplete, localize, reasonsFor, tokensKey, withCurrentRules } from '../store/days';
import { downloadDayFolder, folderName } from '../store/zip';
import type { DayEntry } from '../types';
import { GlassButton, LiquidGlass } from '../ui/glass/LiquidGlass';
import { WhyPanel } from '../ui/WhyPanel';
import { useT } from '../i18n';

type VoiceState = 'idle' | 'loading' | 'speaking';

/** Voice-over with music ducking: the song steps back while the day is read aloud. */
function useVoiceOver(day: DayEntry | null | undefined) {
  const [state, setState] = useState<VoiceState>('idle');
  const stopRef = useRef<(() => void) | null>(null);

  useEffect(() => () => stopRef.current?.(), [day?.id]);

  const toggle = async () => {
    if (!day) return;
    if (state !== 'idle') {
      stopRef.current?.();
      return;
    }
    setState('loading');
    const done = () => {
      stopRef.current = null;
      setState('idle');
    };
    const blob = await getVoice(day);
    if (blob) {
      const url = URL.createObjectURL(blob);
      const a = new Audio(url);
      const finish = () => {
        a.pause();
        URL.revokeObjectURL(url);
        done();
      };
      a.onended = finish;
      stopRef.current = finish;
      try {
        await a.play();
        setState('speaking');
        return;
      } catch {
        finish();
      }
    }
    stopRef.current = browserSpeak(speechText(day), day.tokens.voice, done);
    setState('speaking');
  };

  return { state, toggle };
}

const fmtDate = (iso: string, locale: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

/** Day folder: the living memory + everything it was made of. */
export function Day() {
  const t = useT();
  const plan = usePlan();
  const videoSec = PLAN_LIMITS.videoSec[plan];
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [stored, setDay] = useState<DayEntry | null | undefined>(undefined);
  // demo days follow the interface language
  const day = useMemo(() => (stored ? localize(stored, t.lang) : stored), [stored, t.lang]);
  const [why, setWhy] = useState(false);
  const [zipping, setZipping] = useState(false);
  const voice = useVoiceOver(day);
  const location = useLocation();
  const fresh = (location.state as { fresh?: boolean } | null)?.fresh;
  // right after the first result: offer to keep the diary (soft, dismissable)
  useEffect(() => {
    if (!fresh) return;
    const t = setTimeout(() => void requestAuth('saved'), 6000);
    return () => clearTimeout(t);
  }, [fresh]);
  const sceneRef = useRef<{ engine: SceneEngine; audio: HTMLAudioElement | null } | null>(null);
  const [recording, setRecording] = useState<number | null>(null);
  const [video, setVideo] = useState<Blob | null>(null);

  useEffect(() => {
    let alive = true;
    const load = () =>
      getDay(id)
        .then((d) => alive && setDay(isComplete(d) ? withCurrentRules(d) : null))
        .catch((e) => {
          console.warn('day: load failed', (e as Error).message);
          if (alive) setDay(null);
        });
    void load();
    // the day may arrive from the cloud a moment later (another device, first sign-in)
    window.addEventListener(SYNC_EVENT, load);
    return () => {
      alive = false;
      window.removeEventListener(SYNC_EVENT, load);
    };
  }, [id]);

  const reasons = useMemo(() => (day ? reasonsFor(day, t.lang) : []), [day, t.lang]);
  const photoUrls = useMemo(() => (day ? day.photos.map((p) => URL.createObjectURL(p)) : []), [day]);
  useEffect(() => () => photoUrls.forEach(URL.revokeObjectURL), [photoUrls]);

  if (day === undefined) return null;
  if (day === null)
    return (
      <section className="space-y-4 py-20 text-center">
        <h1 className="font-display text-4xl">{t('day.missing')}</h1>
        <Link to="/archive" className="underline underline-offset-4 opacity-70">{t('day.toArchive')}</Link>
      </section>
    );

  /** Records the scene once; reused by «Save video» and by the folder. */
  const recordVideo = async (): Promise<Blob | null> => {
    const scene = sceneRef.current;
    if (!scene || recording !== null) return null;
    setRecording(0);
    try {
      const blob = await recordScene({ engine: scene.engine, audio: scene.audio, day, seconds: videoSec, watermark: plan !== 'pro', onProgress: setRecording });
      setVideo(blob);
      return blob;
    } catch (e) {
      console.warn('video: failed', (e as Error).message);
      return null;
    } finally {
      setRecording(null);
    }
  };

  const saveVideo = async () => {
    const blob = await recordVideo();
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${folderName(day)}.${blob.type.includes('mp4') ? 'mp4' : 'webm'}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };

  const download = async () => {
    await requestAuth('download');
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
      const voiceBlob = d.voice ?? (await getVoice(d).catch(() => null));
      // the folder always carries the moving memory: record it now if it was not saved yet
      const clip = video ?? (await recordVideo());
      await downloadDayFolder(voiceBlob ? { ...d, voice: voiceBlob } : d, reasons, clip ? { video: clip } : undefined);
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
        className="grid items-start gap-8 md:grid-cols-[minmax(0,28rem)_minmax(0,1fr)]"
      >
        <div className="space-y-4">
          <Scene
            key={day.id}
            day={day}
            musicVolume={voice.state === 'speaking' ? 0.18 : 0.9}
            onEngine={(engine, audio) => (sceneRef.current = { engine, audio })}
          />
          <div className="flex flex-wrap gap-2">
            <GlassButton onClick={voice.toggle} className="w-full whitespace-nowrap">
              {voice.state === 'loading' ? t('day.listen.loading') : voice.state === 'speaking' ? t('day.listen.stop') : t('day.listen')}
            </GlassButton>
            <GlassButton onClick={() => setWhy(true)} className="flex-1 whitespace-nowrap">{t('day.why')}</GlassButton>
            <GlassButton onClick={download} disabled={zipping} className="flex-1 whitespace-nowrap">
              {zipping ? (recording !== null ? t('day.video.rec', { s: Math.ceil(videoSec - recording * videoSec) }) : t('day.download.busy')) : t('day.download')}
            </GlassButton>
            <GlassButton onClick={saveVideo} disabled={recording !== null} className="relative w-full overflow-hidden whitespace-nowrap">
              {recording !== null && (
                <span className="absolute inset-y-0 left-0 -z-10 bg-fg/15 transition-[width]" style={{ width: `${Math.round(recording * 100)}%` }} />
              )}
              {recording !== null ? t('day.video.rec', { s: Math.ceil(videoSec - recording * videoSec) }) : video ? t('day.video.again') : t('day.video', { s: videoSec })}
            </GlassButton>
          </div>
        </div>

        <LiquidGlass className="space-y-6 p-6 sm:p-8">
          <div>
            <p className="text-xs uppercase tracking-[0.25em] opacity-60">📁 {folderName(day)}</p>
            <h1 className="mt-3 font-display text-4xl leading-tight sm:text-5xl">{day.title}</h1>
            <p className="mt-2 text-sm opacity-60">{fmtDate(day.date, t.locale)}</p>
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
              <div className="grid h-14 w-14 place-items-center rounded-lg bg-fg/10 text-xl">♪</div>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate">{day.song.title}</p>
              <p className="truncate text-sm opacity-60">
                {[day.song.artist, day.song.year, day.song.genre].filter(Boolean).join(' · ')}
              </p>
            </div>
            {day.song.externalUrl && (
              <a href={day.song.externalUrl} target="_blank" rel="noreferrer" className="shrink-0 pr-2 text-sm underline underline-offset-4 opacity-80">
                {t('day.song.open')}
              </a>
            )}
          </LiquidGlass>
        </LiquidGlass>
      </motion.section>

      <div className="mt-10 text-center">
        <button onClick={() => setConfirmDelete(true)} className="inline-flex items-center gap-2 text-sm opacity-50 transition hover:text-red-400 hover:opacity-100">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>
          {t('delete.title')}
        </button>
      </div>
      <ConfirmDelete
        title={confirmDelete ? day.title : null}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={async () => {
          await deleteDay(day);
          navigate('/archive', { replace: true });
        }}
      />
      <WhyPanel day={day} reasons={reasons} open={why} onClose={() => setWhy(false)} />
    </>
  );
}
