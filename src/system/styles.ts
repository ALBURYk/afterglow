import type { StyleId } from '../types';

export type StyleDef = {
  id: StyleId;
  name: string;
  why: string;
};

/** 5 art modes. Parameters filled in phase 1. */
export const STYLES: Record<StyleId, StyleDef> = {
  monet: { id: 'monet', name: 'Моне', why: 'размытые края = мягкость памяти, свет важнее формы' },
  kandinsky: { id: 'kandinsky', name: 'Кандинский', why: 'напряжение линий = давление, ритм = спешка' },
  film: { id: 'film', name: 'Плёнка', why: 'ностальгия, «уже прошло»' },
  zen: { id: 'zen', name: 'Дзен', why: 'воздух = спокойствие, пауза' },
  collage: { id: 'collage', name: 'Коллаж', why: 'игра, праздник, движение' },
};
