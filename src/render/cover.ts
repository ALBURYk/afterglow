// Still frame of a day's scene → JPEG blob for archive cards and the ZIP.
import type { DayEntry } from '../types';
import { loadPhoto, SceneEngine } from './engine';

const W = 480;
const H = 600;

export async function renderCover(day: Pick<DayEntry, 'id' | 'tokens' | 'photos'>): Promise<Blob | null> {
  const host = document.createElement('div');
  host.style.cssText = `position:fixed;left:-10000px;top:0;width:${W}px;height:${H}px;pointer-events:none`;
  document.body.appendChild(host);
  let engine: SceneEngine | null = null;
  try {
    const photos = await Promise.all(day.photos.slice(0, 12).map(loadPhoto));
    engine = new SceneEngine({ container: host, dayId: day.id, tokens: day.tokens, photos, still: SceneEngine.coverTime(day.tokens) });
    return await new Promise<Blob | null>((res) => engine!.canvas.toBlob(res, 'image/jpeg', 0.88));
  } catch (e) {
    console.warn('cover: failed', (e as Error).message);
    return null;
  } finally {
    engine?.destroy();
    host.remove();
  }
}
