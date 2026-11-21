import { authEnabled, requestAuth } from '../store/auth';
import { PLAN_LIMITS, refreshQuota, useQuota } from '../store/quota';
import { Link } from 'react-router-dom';
import { useT } from '../i18n';

// mirrors api/_lib/guard.ts defaults (the server is the source of truth)


const LIMIT_USER = PLAN_LIMITS.memories.free;
const LIMIT_PRO = PLAN_LIMITS.memories.pro;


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
          <button onClick={() => requestAuth('manual').then(() => refreshQuota())} className="underline underline-offset-4">
            {t('quota.more', { n: LIMIT_USER })}
          </button>
        </>
      )}
      {q.plan === 'free' && (
        <>
          {' · '}
          <Link to="/pro" className="underline underline-offset-4">
            {t('quota.pro', { n: LIMIT_PRO })}
          </Link>
        </>
      )}
    </p>
  );
}
