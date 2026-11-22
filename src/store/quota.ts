// Today's free memories (server is the source of truth: /api/quota).
import { useEffect, useSyncExternalStore } from 'react';
import { authFetch } from './auth';

export type Plan = 'guest' | 'free' | 'pro';
/** proUntil: set when Pro comes from a promo code. */
export type Quota = { used: number; limit: number; left: number; signedIn: boolean; plan: Plan; proUntil?: string };

/** What each plan unlocks on the client (the server enforces the daily limit). */
export const PLAN_LIMITS = {
  memories: { guest: 3, free: 5, pro: 20 },
  photos: { guest: 6, free: 6, pro: 12 },
  videoSec: { guest: 20, free: 20, pro: 60 },
} as const;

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

export async function refreshQuota(fresh = false): Promise<Quota | null> {
  try {
    const r = await authFetch(fresh ? '/api/quota?fresh=1' : '/api/quota');
    if (r.ok) {
      const q = (await r.json()) as Quota;
      set(q);
      return q;
    }
  } catch {
    /* offline: keep the last value */
  }
  return current;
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

export function usePlan(): Plan {
  return useQuota()?.plan ?? 'guest';
}
