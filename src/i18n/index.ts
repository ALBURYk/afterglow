// Language choice (English by default) stored per browser + React hooks.
import { useSyncExternalStore } from 'react';
import { isLang, localeOf, translate, type Key, type Lang, type Vars } from './core';

export { LANGS, localeOf, translate, type Key, type Lang } from './core';

const STORAGE = 'afterglow.lang';

let current: Lang = (() => {
  try {
    const saved = localStorage.getItem(STORAGE);
    return isLang(saved) ? saved : 'en';
  } catch {
    return 'en';
  }
})();
const listeners = new Set<() => void>();
if (typeof document !== 'undefined') document.documentElement.lang = current;

export const getLang = () => current;

export function setLang(lang: Lang) {
  current = lang;
  try {
    localStorage.setItem(STORAGE, lang);
  } catch {
    /* private mode */
  }
  document.documentElement.lang = lang;
  listeners.forEach((l) => l());
}

export const useLang = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
  );

export function useT() {
  const lang = useLang();
  return Object.assign((key: Key, vars?: Vars) => translate(lang, key, vars), { lang, locale: localeOf(lang) });
}
