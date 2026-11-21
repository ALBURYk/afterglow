import type { CaptionFont, DesignTokens, GrainType, MoodVector, Transition } from '../types';
import { bpmFromTempo } from './mood';
import { genreKind, hueShift, type RuleContext } from './rules';
import { STYLES } from './styles';

const level = (x: number, low: string, mid: string, high: string) => (x < 0.38 ? low : x > 0.62 ? high : mid);

const TRANSITION: Record<Transition, string> = {
  crossfade: 'медленный кроссфейд',
  dissolve: 'растворение кадров',
  cut: 'резкие склейки',
  wipe: 'шторка, как в старом проекторе',
  bounce: 'подпрыгивание в бит',
};

const GRAIN: Record<GrainType, string> = {
  none: 'без зерна',
  fine: 'мелкое цифровое зерно',
  film16: 'крупное зерно 16-мм плёнки',
  film35: 'зерно 35-мм плёнки',
  paper: 'фактура бумаги',
};

const FONT: Record<CaptionFont, string> = {
  caveat: 'простой рукописный почерк',
  marck: 'старомодная каллиграфия',
  amatic: 'узкий нервный почерк',
  neucha: 'ровный почерк маркером',
};

const TIME: Record<MoodVector['timeOfDay'], string> = {
  morning: 'Утром',
  day: 'Днём',
  evening: 'Вечером',
  night: 'Ночью',
};

const SEASON: Record<MoodVector['season'], string> = {
  winter: 'зима',
  spring: 'весна',
  summer: 'лето',
  autumn: 'осень',
};

/**
 * DesignTokens + MoodVector → 4–6 human reasons «input → visual decision».
 * Must mirror rules.ts: any rule change → update here.
 */
export function explain(t: DesignTokens, m: MoodVector, ctx?: Omit<RuleContext, 'photoPalette'>): string[] {
  const style = STYLES[t.style];
  const bpm = bpmFromTempo(m.tempo);
  const mode = m.major ? 'мажоре' : 'миноре';
  const reasons: string[] = [];

  // 1. style from valence × energy
  const v = level(m.valence, 'грустный', 'ровный', 'светлый');
  const e = level(m.energy, 'тихий', 'спокойный', 'насыщенный');
  reasons.push(`День ${v} и ${e} → режим «${style.name}»: ${style.why}.`);

  // 2. song tempo & mode → cut rate, air, saturation
  const pace = t.cutRateSec >= 6 ? 'медленная' : t.cutRateSec >= 3 ? 'размеренная' : 'быстрая';
  reasons.push(
    `Песня ${bpm} BPM в ${mode} → ${pace} смена кадров (раз в ${t.cutRateSec} с)` +
      (m.major ? ' и сочные цвета.' : ', больше воздуха и приглушённые цвета.'),
  );

  // 3. warmth → hue shift (not valence!)
  const { deg } = hueShift(m.warmth);
  const dir = m.warmth >= 0.5 ? 'к янтарю' : 'к холодной стали';
  reasons.push(
    deg < 6
      ? `Свет на фото нейтральный → палитра взята с фото почти без сдвига.`
      : `${m.warmth >= 0.5 ? 'Тепло' : 'Холод'} дня (свет фото, ${SEASON[m.season]}${m.intimacy > 0.6 ? ', близкие рядом' : ''}) → цвета фото сдвинуты ${dir}.`,
  );

  // 4. energy → motion & transitions
  const amp = level(t.motionAmp, 'едва заметное', 'плавное', 'сильное');
  const pulse = t.pulseBpm < bpm ? `пульс на каждую вторую долю (${Math.round(t.pulseBpm)} уд/мин)` : `пульс в каждую долю (${Math.round(t.pulseBpm)} уд/мин)`;
  reasons.push(`Энергия дня → ${amp} движение и ${TRANSITION[t.transition]}; ${pulse}.`);

  // 5. era / genre → grain & font
  if (ctx?.songYear || ctx?.songGenre) {
    const era = ctx.songYear ? `${ctx.songYear} года` : '';
    const genre = ctx.songGenre && genreKind(ctx.songGenre) !== 'other' ? ctx.songGenre.toLowerCase() : '';
    const src = [genre, era].filter(Boolean).join(', ');
    reasons.push(`Песня ${src ? `(${src}) ` : ''}→ ${GRAIN[t.grain.type]} и ${FONT[t.captionFont]} в подписи.`);
  }

  // 6. time of day / intimacy → light & voice
  const voice =
    t.voice.kind === 'lively' ? 'живой быстрый голос' : t.voice.kind === 'low' ? (t.voice.rate > 1 ? 'низкий напряжённый голос' : 'низкий медленный голос') : t.voice.kind === 'warm' ? 'тёплый неторопливый голос' : 'тихий мягкий голос';
  const who = m.intimacy > 0.6 ? 'близкие рядом' : m.intimacy < 0.35 ? 'наедине с собой' : 'среди людей';
  reasons.push(`${TIME[m.timeOfDay]}, ${who} → ${m.timeOfDay === 'night' || m.timeOfDay === 'evening' ? 'цвета темнее, ' : ''}${voice} озвучки.`);

  return reasons.slice(0, 6);
}
