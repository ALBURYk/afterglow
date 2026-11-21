// «Download folder»: the day as a folder — text, photos, song link (never the audio), cover, reasons, voice, video.
import JSZip from 'jszip';
import { getLang, localeOf, translate } from '../i18n';
import type { DayEntry } from '../types';

const ext = (b: Blob, fallback: string) => {
  const t = b.type.split('/')[1];
  return t ? t.replace('jpeg', 'jpg').replace('x-m4a', 'm4a') : fallback;
};

const safeName = (s: string) => s.replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, ' ').trim().slice(0, 80);

export const folderName = (day: Pick<DayEntry, 'date' | 'title'>) => `${day.date} — ${safeName(day.title)}`;

export async function downloadDayFolder(day: DayEntry, reasons: string[], extra?: { video?: Blob }) {
  const zip = new JSZip();
  const dir = zip.folder(folderName(day))!;
  const date = new Date(`${day.date}T12:00:00`).toLocaleDateString(localeOf(getLang()), { day: 'numeric', month: 'long', year: 'numeric' });

  dir.file('text.txt', `${day.title}\n${date}\n\n${day.text}\n\n— ${day.caption}\n`);
  day.photos.forEach((p, i) => dir.file(`photos/photo-${i + 1}.${ext(p, 'jpg')}`, p));
  dir.file(
    'song.json',
    JSON.stringify(
      {
        title: day.song.title,
        artist: day.song.artist,
        year: day.song.year,
        genre: day.song.genre,
        link: day.song.externalUrl ?? null,
        preview: day.song.previewUrl ?? null,
        note: translate(getLang(), 'zip.songNote'),
      },
      null,
      2,
    ),
  );
  dir.file('why.txt', `${translate(getLang(), 'zip.why')}\n\n${reasons.map((r) => `• ${r}`).join('\n')}\n`);
  if (day.cover) dir.file('memory.jpg', day.cover);
  if (day.voice) dir.file('voice.mp3', day.voice);
  if (extra?.video) dir.file(`memory.${extra.video.type.includes('mp4') ? 'mp4' : 'webm'}`, extra.video);

  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${folderName(day)}.zip`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
