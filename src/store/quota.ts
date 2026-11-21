// Today's free memories (server is the source of truth: /api/quota).
import { useEffect, useSyncExternalStore } from 'react';
import { authFetch } from './auth';

export type Quota = { used: number; limit: number; left: number; signedIn: boolean };

export class QuotaError extends Error {
  quota?: Quota;
  constructor(quota?: Quota) {
    super('daily limit reached');
    this.quota = quota;
  }
}

let current: Quota | null = null;
const listeners = new Set<() => void>();
const set = (q: Quota | null) => {
  current = q;
  listeners.forEach((l) => l());
};

export async function refreshQuota(): Promise<void> {
  try {
    const r = await authFetch('/api/quota');
    if (r.ok) set((await r.json()) as Quota);
  } catch {
    /* offline: keep the last value */
  }
}

export const setQuota = (q: Quota | undefined) => q && set(q);

export function useQuota(): Quota | null {
  const q = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
  );
  useEffect(() => {
    void refreshQuota();
  }, []);
  return q;
}
