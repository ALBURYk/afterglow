// Keyword-based text analysis. Used when the LLM is unavailable (no key, network, refusal).
// Pure, shared by /api/analyze and the client.
import type { Season, TextAnalysis, TimeOfDay } from '../types';

type Lexicon = { words: string[]; w: number }[];

const VALENCE: Lexicon = [
  { w: 1, words: ['счаст', 'радост', 'рад', 'смея', 'смех', 'улыб', 'тепл', 'уют', 'люб', 'прекрас', 'класс', 'кайф', 'празд', 'весел', 'восторг', 'нежн', 'спокойн', 'happy', 'joy', 'love', 'laugh', 'smile', 'cozy', 'great', 'wonderful'] },
  { w: -1, words: ['грус', 'печал', 'тоск', 'устал', 'одинок', 'плак', 'слёз', 'слез', 'злю', 'зло', 'страх', 'боюсь', 'тревог', 'стресс', 'дедлайн', 'плохо', 'больн', 'скуч', 'потер', 'жаль', 'sad', 'tired', 'lonely', 'cry', 'angry', 'stress', 'deadline', 'bad'] },
];

const ENERGY: Lexicon = [
  { w: 1, words: ['бег', 'танц', 'вечерин', 'шумн', 'громк', 'концерт', 'спеш', 'быстр', 'суета', 'дедлайн', 'аврал', 'праздн', 'прыг', 'кричал', 'много', 'толп', 'run', 'dance', 'party', 'loud', 'rush', 'busy', 'crowd'] },
  { w: -1, words: ['тих', 'медлен', 'спокой', 'лениво', 'сон', 'спал', 'дожд', 'чай', 'книг', 'плед', 'дом', 'тишин', 'одна', 'один', 'пауз', 'quiet', 'slow', 'calm', 'rain', 'tea', 'book', 'sleep'] },
];

const INTIMACY_CLOSE = ['мам', 'пап', 'бабуш', 'дедуш', 'сестр', 'брат', 'друг', 'подруг', 'любим', 'семь', 'муж', 'жена', 'парень', 'девушк', 'вместе', 'обнял', 'мы ', 'family', 'friend', 'together', 'mom', 'dad'];
const INTIMACY_ALONE = ['один', 'одна', 'одиноч', 'сам ', 'сама', 'никого', 'толп', 'незнаком', 'коллег', 'офис', 'alone', 'myself', 'crowd', 'office'];

const TIME: [TimeOfDay, string[]][] = [
  ['night', ['ночь', 'ночью', 'полноч', 'night', 'midnight']],
  ['morning', ['утро', 'утром', 'рассвет', 'завтрак', 'morning', 'sunrise']],
  ['evening', ['вечер', 'закат', 'ужин', 'evening', 'sunset', 'dinner']],
  ['day', ['днём', 'днем', 'обед', 'полдень', 'afternoon', 'noon']],
];

const SEASON: [Season, string[]][] = [
  ['winter', ['зим', 'снег', 'мороз', 'новый год', 'ёлк', 'winter', 'snow']],
  ['spring', ['весн', 'цвет', 'апрел', 'май', 'spring', 'blossom']],
  ['summer', ['лет', 'пляж', 'море', 'жар', 'июл', 'август', 'summer', 'beach', 'sea']],
  ['autumn', ['осен', 'листь', 'листопад', 'октябр', 'ноябр', 'сентябр', 'autumn', 'fall', 'leaves']],
];

const PLACES = ['парк', 'офис', 'дом', 'кафе', 'пляж', 'море', 'лес', 'город', 'улиц', 'метро', 'кухн', 'балкон', 'горы', 'река', 'университет', 'школ'];

const count = (text: string, words: string[]) => words.reduce((n, w) => n + (text.includes(w) ? 1 : 0), 0);

const score = (text: string, lex: Lexicon) => {
  let s = 0;
  for (const { w, words } of lex) s += w * count(text, words);
  // squash into 0..1 around 0.5
  return 0.5 + 0.5 * Math.tanh(s / 3);
};

const pick = <T extends string>(text: string, table: [T, string[]][], fallback: T): T => {
  let best: T = fallback;
  let bestN = 0;
  for (const [k, words] of table) {
    const n = count(text, words);
    if (n > bestN) {
      best = k;
      bestN = n;
    }
  }
  return best;
};

export function seasonFromDate(date: Date): Season {
  const m = date.getMonth();
  if (m <= 1 || m === 11) return 'winter';
  if (m <= 4) return 'spring';
  if (m <= 7) return 'summer';
  return 'autumn';
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Short title from the most telling words of the entry: 3–7 words. */
function makeTitle(text: string, places: string[], season: Season): string {
  const firstSentence = text.split(/[.!?\n]/).map((s) => s.trim()).find((s) => s.split(/\s+/).length >= 3) ?? '';
  const words = firstSentence.replace(/[«»"“”,;:()—–-]/g, ' ').split(/\s+/).filter(Boolean);
  if (words.length >= 3) return capitalize(words.slice(0, Math.min(6, words.length)).join(' ').toLowerCase());
  const seasonWord = { winter: 'Зимний', spring: 'Весенний', summer: 'Летний', autumn: 'Осенний' }[season];
  return `${seasonWord} день ${places[0] ? `и ${places[0]}` : 'без спешки'}`;
}

export function heuristicAnalysis(raw: string, now = new Date()): TextAnalysis {
  const text = ` ${raw.toLowerCase()} `;
  const close = count(text, INTIMACY_CLOSE);
  const alone = count(text, INTIMACY_ALONE);
  const intimacy = 0.5 + 0.5 * Math.tanh((close - alone) / 2);
  const season = pick(text, SEASON, seasonFromDate(now));
  const places = PLACES.filter((p) => text.includes(p));
  const caption = raw.split(/[.!?\n]/).map((s) => s.trim()).find(Boolean) ?? '';

  return {
    valence: score(text, VALENCE),
    energy: score(text, ENERGY),
    intimacy,
    timeOfDay: pick(text, TIME, 'day'),
    season,
    places,
    people: [],
    keyDetails: [],
    title: makeTitle(raw, places, season),
    caption: caption.length > 90 ? caption.slice(0, 87) + '…' : caption,
  };
}
