import Dexie, { type Table } from 'dexie';
import type { DayEntry } from '../types';

class AfterglowDB extends Dexie {
  days!: Table<DayEntry, string>;
  constructor() {
    super('afterglow');
    this.version(1).stores({ days: 'id, date, createdAt, title' });
  }
}

export const db = new AfterglowDB();

/** Stores only DayEntry fields (drops UI extras like reasons). */
export async function saveDay(day: DayEntry): Promise<void> {
  const { id, date, createdAt, text, photos, song, songFile, analysis, mood, tokens, title, caption, voice, cover, coverKey, isDemo, i18n } = day;
  await db.days.put({ id, date, createdAt, text, photos, song, songFile, analysis, mood, tokens, title, caption, voice, cover, coverKey, isDemo, i18n });
}

export const getDay = (id: string) => db.days.get(id);
