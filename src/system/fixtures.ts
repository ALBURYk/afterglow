// 5 contrasting test days (used by tests; can seed demo later).
import type { MusicAnalysis, PhotoAnalysis, SongRef, TextAnalysis } from '../types';

export type DayFixture = {
  id: string;
  label: string;
  text: TextAnalysis;
  photo: PhotoAnalysis;
  music: MusicAnalysis;
  song: Pick<SongRef, 'year' | 'genre'>;
};

const t = (p: Partial<TextAnalysis> & Pick<TextAnalysis, 'valence' | 'energy' | 'intimacy' | 'timeOfDay' | 'season' | 'title'>): TextAnalysis => ({
  places: [],
  people: [],
  keyDetails: [],
  caption: '',
  ...p,
});

export const FIXTURES: DayFixture[] = [
  {
    id: 'autumn-park',
    label: 'осенний парк',
    text: t({ valence: 0.3, energy: 0.25, intimacy: 0.3, timeOfDay: 'day', season: 'autumn', title: 'Последние листья в старом парке' }),
    photo: { palette: ['#b5652b', '#d9a05b', '#5e4a3a', '#8c8a6b'], brightness: 0.45, contrast: 0.4, warmth: 0.8 },
    music: { bpm: 76, energy: 0.3, major: false, measured: true },
    song: { year: 1966, genre: 'Vocal' },
  },
  {
    id: 'office-night',
    label: 'ночь в офисе',
    text: t({ valence: 0.3, energy: 0.75, intimacy: 0.2, timeOfDay: 'night', season: 'winter', title: 'Дедлайн и холодный свет мониторов' }),
    photo: { palette: ['#1f3b57', '#6fa8c9', '#2a2a33', '#d6e4ee'], brightness: 0.25, contrast: 0.7, warmth: 0.2 },
    music: { bpm: 128, energy: 0.85, major: false, measured: true },
    song: { year: 2019, genre: 'Techno' },
  },
  {
    id: 'birthday',
    label: 'день рождения',
    text: t({ valence: 0.9, energy: 0.85, intimacy: 0.85, timeOfDay: 'evening', season: 'spring', title: 'Торт, свечи и все свои' }),
    photo: { palette: ['#e8436a', '#f5c542', '#3fa7d6', '#f2e6d8'], brightness: 0.7, contrast: 0.6, warmth: 0.7 },
    music: { bpm: 120, energy: 0.8, major: true, measured: true },
    song: { year: 1983, genre: 'Pop' },
  },
  {
    id: 'rainy-morning',
    label: 'дождливое утро одному',
    text: t({ valence: 0.5, energy: 0.2, intimacy: 0.15, timeOfDay: 'morning', season: 'spring', title: 'Дождь за окном и чай' }),
    photo: { palette: ['#9aa3a6', '#5c6b70', '#d8dad5'], brightness: 0.4, contrast: 0.25, warmth: 0.4 },
    music: { bpm: 70, energy: 0.25, major: false, measured: true },
    song: { year: 2014, genre: 'Ambient' },
  },
  {
    id: 'beach-friends',
    label: 'пляж с друзьями',
    text: t({ valence: 0.8, energy: 0.4, intimacy: 0.8, timeOfDay: 'evening', season: 'summer', title: 'Закат, песок и друзья рядом' }),
    photo: { palette: ['#f08a4b', '#f7c98b', '#3b7ea1', '#e9d8c0'], brightness: 0.65, contrast: 0.45, warmth: 0.75 },
    music: { bpm: 90, energy: 0.4, major: true, measured: true },
    song: { year: 2008, genre: 'Indie Rock' },
  },
];
