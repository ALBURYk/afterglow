import type { StyleId, Transition } from '../types';

export type StyleDef = {
  id: StyleId;
  name: string;
  /** художественная техника */
  technique: string;
  /** какое настроение передаёт */
  mood: string;
  /** почему это работает */
  why: string;
  /** beats of the song per frame change (before minor slow-down) */
  beatsPerCut: number;
  transition: Transition;
  motionFactor: number;
  airBase: number;
  saturationFactor: number;
  blurBase: number;
  grainFactor: number;
  /** background (palette[0]) lightness & saturation */
  bg: { l: number; s: number };
};

/** 5 art modes. Picked by valence × energy quadrant in rules.ts. */
export const STYLES: Record<StyleId, StyleDef> = {
  monet: {
    id: 'monet',
    name: 'Моне',
    technique: 'мазки, рассеянный свет, медленный кроссфейд',
    mood: 'светлое и спокойное',
    why: 'размытые края = мягкость памяти, свет важнее формы',
    beatsPerCut: 16,
    transition: 'crossfade',
    motionFactor: 0.75,
    airBase: 0.22,
    saturationFactor: 1.0,
    blurBase: 0.55,
    grainFactor: 0.6,
    bg: { l: 0.9, s: 0.28 },
  },
  kandinsky: {
    id: 'kandinsky',
    name: 'Кандинский',
    technique: 'геометрия, жёсткая сетка, резкие склейки',
    mood: 'напряжённое и быстрое',
    why: 'напряжение линий = давление, ритм = спешка',
    beatsPerCut: 4,
    transition: 'cut',
    motionFactor: 1.0,
    airBase: 0.06,
    saturationFactor: 0.95,
    blurBase: 0,
    grainFactor: 0.5,
    bg: { l: 0.08, s: 0.12 },
  },
  film: {
    id: 'film',
    name: 'Плёнка',
    technique: 'зерно, выцветание, виньетка, light leak',
    mood: 'грустное и тихое',
    why: 'ностальгия, «уже прошло»',
    beatsPerCut: 12,
    transition: 'dissolve',
    motionFactor: 0.6,
    airBase: 0.16,
    saturationFactor: 0.72,
    blurBase: 0.2,
    grainFactor: 1.5,
    bg: { l: 0.11, s: 0.16 },
  },
  zen: {
    id: 'zen',
    name: 'Дзен',
    technique: 'японский минимализм, пустота, одна тушевая линия',
    mood: 'ровное и тихое',
    why: 'воздух = спокойствие, пауза',
    beatsPerCut: 24,
    transition: 'crossfade',
    motionFactor: 0.35,
    airBase: 0.55,
    saturationFactor: 0.55,
    blurBase: 0.1,
    grainFactor: 0.45,
    bg: { l: 0.93, s: 0.12 },
  },
  collage: {
    id: 'collage',
    name: 'Коллаж в духе Матисса',
    technique: 'вырезки, плоские яркие пятна, подпрыгивание в бит',
    mood: 'радостное и энергичное',
    why: 'игра, праздник, движение',
    beatsPerCut: 8,
    transition: 'bounce',
    motionFactor: 1.1,
    airBase: 0.1,
    saturationFactor: 1.3,
    blurBase: 0,
    grainFactor: 0.7,
    bg: { l: 0.9, s: 0.55 },
  },
};
