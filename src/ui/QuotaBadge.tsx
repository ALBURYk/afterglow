import { authEnabled, requestAuth } from '../store/auth';
import { refreshQuota, useQuota } from '../store/quota';

// mirrors api/_lib/guard.ts defaults (the server is the source of truth)
export const LIMIT_GUEST = 3;
export const LIMIT_USER = 10;

const word = (n: number) => (n % 10 === 1 && n % 100 !== 11 ? 'воспоминание' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'воспоминания' : 'воспоминаний');

export function QuotaBadge({ className = '' }: { className?: string }) {
  const q = useQuota();
  if (!q) return null;
  return (
    <p className={`text-xs opacity-60 ${className}`}>
      {q.left > 0 ? `Сегодня ещё ${q.left} ${word(q.left)} из ${q.limit}` : 'На сегодня воспоминания закончились — приходи завтра'}
      {!q.signedIn && authEnabled && (
        <>
          {' · '}
          <button onClick={() => requestAuth('manual').then(refreshQuota)} className="underline underline-offset-4">
            войти — будет {LIMIT_USER}
          </button>
        </>
      )}
    </p>
  );
}
