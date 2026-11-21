// Dark (default, cinematic) or light (paper) interface; remembered per browser.
import { useSyncExternalStore } from 'react';

export type Theme = 'dark' | 'light';
const KEY = 'afterglow.theme';
const listeners = new Set<() => void>();

let current: Theme = (() => {
  try {
    return localStorage.getItem(KEY) === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
})();

const apply = () => {
  document.documentElement.dataset.theme = current;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', current === 'light' ? '#f3eee6' : '#0b0a0c');
};
if (typeof document !== 'undefined') apply();

export function setTheme(t: Theme) {
  current = t;
  try {
    localStorage.setItem(KEY, t);
  } catch {
    /* private mode */
  }
  apply();
  listeners.forEach((l) => l());
}

export const useTheme = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
  );
