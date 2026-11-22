// Soft Google sign-in (Google Identity Services). Optional: without VITE_GOOGLE_CLIENT_ID the site works as guest-only.
// The ID token is sent to our API, which verifies it and gives signed-in users a larger daily limit.
import { useSyncExternalStore } from 'react';
import { getLang } from '../i18n';
import { cloudAccessToken, cloudRestore, cloudSignIn, cloudSignOut } from './cloud';

export const GOOGLE_CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) || '';
export const authEnabled = !!GOOGLE_CLIENT_ID;

export type User = { name: string; email: string; picture?: string; exp: number };

const TOKEN_KEY = 'afterglow.idToken';
const DISMISS_KEY = 'afterglow.gate.dismissed';

type GoogleId = {
  initialize: (o: Record<string, unknown>) => void;
  renderButton: (el: HTMLElement, o: Record<string, unknown>) => void;
  prompt: () => void;
  disableAutoSelect: () => void;
};
declare global {
  interface Window {
    google?: { accounts: { id: GoogleId } };
  }
}

const store = {
  token: null as string | null,
  user: null as User | null,
  gate: null as null | { reason: GateReason; resolve: () => void },
  listeners: new Set<() => void>(),
};
const emit = () => store.listeners.forEach((l) => l());

const safe = <T,>(f: () => T, fallback: T): T => {
  try {
    return f();
  } catch {
    return fallback;
  }
};

function decode(token: string): User | null {
  try {
    const p = JSON.parse(decodeURIComponent(escape(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')))));
    return { name: p.given_name || p.name || p.email, email: p.email, picture: p.picture, exp: p.exp * 1000 };
  } catch {
    return null;
  }
}

function setToken(token: string | null) {
  store.token = token;
  store.user = token ? decode(token) : null;
  safe(() => (token ? localStorage.setItem(TOKEN_KEY, token) : localStorage.removeItem(TOKEN_KEY)), undefined);
  emit();
  if (token) void cloudSignIn(token); // same Google token opens the cloud diary
  if (token && store.gate) {
    store.gate.resolve();
    store.gate = null;
    emit();
  }
}

// restore session
{
  const saved = safe(() => localStorage.getItem(TOKEN_KEY), null);
  const user = saved ? decode(saved) : null;
  if (saved && user) {
    store.token = saved;
    store.user = user;
    // signed in before the cloud existed (or on reload): open the cloud diary with the same token
    if (user.exp > Date.now() + 60_000) void cloudRestore(saved);
  }
}

let gis: Promise<GoogleId | null> | null = null;
export function loadGoogle(): Promise<GoogleId | null> {
  if (!authEnabled) return Promise.resolve(null);
  gis ??= new Promise((resolve) => {
    const done = () => {
      const id = window.google?.accounts.id ?? null;
      id?.initialize({ client_id: GOOGLE_CLIENT_ID, callback: (r: { credential?: string }) => r.credential && setToken(r.credential), auto_select: true, use_fedcm_for_prompt: true });
      resolve(id);
    };
    if (window.google?.accounts) return done();
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = done;
    s.onerror = () => resolve(null);
    document.head.appendChild(s);
  });
  return gis;
}

/** Token for API calls (expired tokens are not sent; a silent refresh is attempted). */
export function currentToken(): string | null {
  if (!store.token || !store.user) return null;
  if (store.user.exp - 60_000 < Date.now()) {
    void loadGoogle().then((g) => g?.prompt());
    return null;
  }
  return store.token;
}

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const token = currentToken();
  const headers = new Headers(init.headers);
  if (token) {
    headers.set('authorization', `Bearer ${token}`);
    const sb = await cloudAccessToken(); // lets the server see a redeemed promo code
    if (sb) headers.set('x-supabase-auth', sb);
  }
  return fetch(input, { ...init, headers });
}

export async function renderGoogleButton(el: HTMLElement) {
  const g = await loadGoogle();
  g?.renderButton(el, { theme: document.documentElement.dataset.theme === 'light' ? 'outline' : 'filled_black', size: 'large', shape: 'pill', text: 'continue_with', locale: getLang(), width: 280 });
}

export function signOut() {
  window.google?.accounts.id.disableAutoSelect();
  void cloudSignOut();
  setToken(null);
}

// ---------- soft gate ----------
export type GateReason = 'saved' | 'archive' | 'download' | 'quota' | 'manual';

const dismissed = () => safe(() => sessionStorage.getItem(DISMISS_KEY) === '1', false);

/** Offers sign-in before an action. Resolves when the user signs in or chooses to continue as a guest. */
export function requestAuth(reason: GateReason): Promise<void> {
  if (!authEnabled || store.user || (reason !== 'quota' && reason !== 'manual' && dismissed())) return Promise.resolve();
  return new Promise((resolve) => {
    store.gate?.resolve();
    store.gate = { reason, resolve };
    emit();
  });
}

export function dismissGate() {
  safe(() => sessionStorage.setItem(DISMISS_KEY, '1'), undefined);
  store.gate?.resolve();
  store.gate = null;
  emit();
}

const subscribe = (l: () => void) => {
  store.listeners.add(l);
  return () => store.listeners.delete(l);
};

export const useUser = () => useSyncExternalStore(subscribe, () => store.user);
export const useGate = () => useSyncExternalStore(subscribe, () => store.gate);
