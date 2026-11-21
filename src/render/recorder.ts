// Video export: the WebGL scene + the constant frame (date, folder title, handwritten caption) + the song → webm.
import type { DayEntry } from '../types';
import type { SceneEngine } from './engine';
import { getLang, localeOf } from '../i18n';
import { CAPTION_FONT, CAPTION_START, captionCharDelay, captionScale, fmtSceneDate, SIZES } from './layout';

export const VIDEO_W = 1080;
export const VIDEO_H = 1350; // 4:5

// MP4 (H.264 + AAC) plays everywhere and seeks properly; WebM is the fallback for browsers without MP4 recording
const MIME = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];

// createMediaElementSource may be called once per element — keep the graph per <audio>
const graphs = new WeakMap<HTMLMediaElement, { ctx: AudioContext; dest: MediaStreamAudioDestinationNode }>();

function audioStream(audio: HTMLMediaElement): MediaStream {
  let g = graphs.get(audio);
  if (!g) {
    const ctx = new AudioContext();
    const src = ctx.createMediaElementSource(audio);
    const dest = ctx.createMediaStreamDestination();
    src.connect(dest);
    src.connect(ctx.destination); // keep it audible
    g = { ctx, dest };
    graphs.set(audio, g);
  }
  void g.ctx.resume();
  return g.dest.stream;
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (ctx.measureText(next).width > maxW && line) {
      lines.push(line);
      line = w;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

type Opts = {
  engine: SceneEngine;
  audio: HTMLAudioElement | null;
  day: Pick<DayEntry, 'date' | 'title' | 'caption' | 'tokens'>;
  seconds?: number;
  /** Free videos carry a small Afterglow mark */
  watermark?: boolean;
  onProgress?: (share: number) => void;
};

export async function recordScene({ engine, audio, day, seconds = 20, watermark = false, onProgress }: Opts): Promise<Blob> {
  const { tokens } = day;
  const ink = tokens.palette[4];
  const font = CAPTION_FONT[tokens.captionFont];
  const capScale = captionScale(tokens, [...day.caption].length);
  const sz = { date: SIZES.date * VIDEO_W, title: SIZES.title * VIDEO_W, caption: SIZES.caption * capScale * VIDEO_W };
  await Promise.all([
    document.fonts.load(`${sz.caption}px ${font}`),
    document.fonts.load(`italic ${sz.title}px 'Cormorant Garamond'`),
    document.fonts.load(`${sz.date}px 'Inter'`),
  ]).catch(() => undefined);

  const out = document.createElement('canvas');
  out.width = VIDEO_W;
  out.height = VIDEO_H;
  const ctx = out.getContext('2d')!;

  engine.setOutputSize({ w: VIDEO_W, h: VIDEO_H });
  engine.restart();
  if (audio) {
    audio.currentTime = 0;
    await audio.play().catch(() => undefined);
  }

  const stream = out.captureStream(30);
  if (audio) audioStream(audio).getAudioTracks().forEach((t) => stream.addTrack(t));
  const mimeType = MIME.find((m) => MediaRecorder.isTypeSupported(m)) ?? '';
  const rec = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 8_000_000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const stopped = new Promise<void>((res) => (rec.onstop = () => res()));

  const padX = VIDEO_W * 0.06;
  const charDelay = captionCharDelay(tokens);
  const chars = [...day.caption];
  const t0 = performance.now();
  let raf: number | undefined;

  const draw = () => {
    const t = (performance.now() - t0) / 1000;
    ctx.drawImage(engine.canvas, 0, 0, VIDEO_W, VIDEO_H);
    ctx.fillStyle = ink;
    ctx.textBaseline = 'top';

    // date + folder title (top-left)
    ctx.globalAlpha = 0.7;
    ctx.font = `${sz.date}px 'Inter', sans-serif`;
    (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${sz.date * 0.25}px`;
    const top = VIDEO_H * 0.032;
    ctx.fillText(fmtSceneDate(day.date, localeOf(getLang())).toLocaleUpperCase(), padX, top);
    (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '0px';
    ctx.globalAlpha = 1;
    ctx.font = `italic ${sz.title}px 'Cormorant Garamond', serif`;
    ctx.fillText(day.title, padX, top + sz.date * 1.6);

    // handwritten caption, written letter by letter like in the scene
    const shown = Math.max(0, Math.min(chars.length, Math.floor((t - CAPTION_START) / charDelay) + 1));
    if (shown > 0) {
      ctx.font = `${sz.caption}px ${font}`;
      const lines = wrap(ctx, day.caption, VIDEO_W - padX * 2);
      const lh = sz.caption * 1.05;
      let y = VIDEO_H * 0.97 - lines.length * lh;
      let left = shown;
      for (const line of lines) {
        const part = [...line].slice(0, Math.max(0, left)).join('');
        ctx.fillText(part, padX, y);
        left -= [...line].length + 1;
        y += lh;
      }
    }

    if (watermark) {
      ctx.globalAlpha = 0.55;
      ctx.font = `italic ${sz.date * 1.5}px 'Cormorant Garamond', serif`;
      ctx.textAlign = 'right';
      ctx.fillText('Afterglow', VIDEO_W - padX, VIDEO_H * 0.032);
      ctx.textAlign = 'left';
      ctx.globalAlpha = 1;
    }

    onProgress?.(Math.min(1, t / seconds));
    if (t < seconds) raf = requestAnimationFrame(draw);
    else rec.stop();
  };

  rec.start(250);
  raf = requestAnimationFrame(draw);
  await stopped;
  if (raf !== undefined) cancelAnimationFrame(raf);
  engine.setOutputSize(null);
  return new Blob(chunks, { type: mimeType.split(';')[0] || 'video/webm' });
}
