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
