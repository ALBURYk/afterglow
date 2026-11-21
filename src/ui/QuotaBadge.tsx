import { authEnabled, requestAuth } from '../store/auth';
import { refreshQuota, useQuota } from '../store/quota';
import { useT } from '../i18n';

// mirrors api/_lib/guard.ts defaults (the server is the source of truth)
export const LIMIT_GUEST = 3;
export const LIMIT_USER = 10;


export function QuotaBadge({ className = '' }: { className?: string }) {
  const t = useT();
  const q = useQuota();
  if (!q) return null;
  return (
    <p className={`text-xs opacity-60 ${className}`}>
      {q.left > 0 ? t('quota.left', { n: q.left, limit: q.limit }) : t('quota.none')}
      {!q.signedIn && authEnabled && (
        <>
          {' · '}
          <button onClick={() => requestAuth('manual').then(refreshQuota)} className="underline underline-offset-4">
            {t('quota.more', { n: LIMIT_USER })}
          </button>
        </>
      )}
    </p>
  );
}
