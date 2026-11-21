import { authEnabled, requestAuth, signOut, useUser } from '../store/auth';
import { refreshQuota } from '../store/quota';

export function AccountChip() {
  const user = useUser();
  if (!authEnabled) return null;
  if (!user)
    return (
      <button onClick={() => requestAuth('manual').then(refreshQuota)} className="rounded-full px-3 py-2 opacity-70 transition hover:opacity-100 sm:px-4">
        Войти
      </button>
    );
  return (
    <button
      onClick={() => {
        signOut();
        void refreshQuota();
      }}
      title={`${user.email} — выйти`}
      className="flex items-center gap-2 rounded-full py-1 pl-1 pr-3 opacity-90 hover:opacity-100"
    >
      {user.picture ? (
        <img src={user.picture} alt="" referrerPolicy="no-referrer" className="h-7 w-7 rounded-full" />
      ) : (
        <span className="grid h-7 w-7 place-items-center rounded-full bg-white/20 text-xs">{user.name.slice(0, 1)}</span>
      )}
      <span className="hidden max-w-24 truncate sm:inline">{user.name}</span>
    </button>
  );
}
