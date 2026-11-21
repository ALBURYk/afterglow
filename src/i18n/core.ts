// Pure translation core (no React, no storage) — usable from rules/explain and tests.
import { de } from './locales/de';
import { en, type Dict } from './locales/en';
import { es } from './locales/es';
import { fr } from './locales/fr';
import { kk } from './locales/kk';
import { pt } from './locales/pt';
import { ru } from './locales/ru';

export const LANGS = [
  { code: 'en', name: 'English', locale: 'en-US' },
  { code: 'ru', name: 'Русский', locale: 'ru-RU' },
  { code: 'kk', name: 'Қазақша', locale: 'kk-KZ' },
  { code: 'es', name: 'Español', locale: 'es-ES' },
  { code: 'fr', name: 'Français', locale: 'fr-FR' },
  { code: 'de', name: 'Deutsch', locale: 'de-DE' },
  { code: 'pt', name: 'Português', locale: 'pt-BR' },
] as const;

export type Lang = (typeof LANGS)[number]['code'];
export type Key = keyof Dict;
export type Vars = Record<string, string | number>;
type Plural = { one: string; few?: string; many?: string; other: string };

const DICTS: Record<Lang, Partial<Dict>> = { en, ru, kk, es, fr, de, pt };

export const isLang = (x: unknown): x is Lang => LANGS.some((l) => l.code === x);
export const localeOf = (lang: Lang) => LANGS.find((l) => l.code === lang)!.locale;

const fill = (s: string, vars?: Vars) => (vars ? s.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? `{${k}}`)) : s);

/** Translate a key (English fallback). Plural keys pick the form for vars.n. */
export function translate(lang: Lang, key: Key, vars?: Vars): string {
  const v = (DICTS[lang][key] ?? en[key]) as string | Plural;
  if (typeof v === 'string') return fill(v, vars);
  const form = new Intl.PluralRules(localeOf(lang)).select(Number(vars?.n ?? 0)) as keyof Plural;
  return fill(v[form] ?? v.other, vars);
}
