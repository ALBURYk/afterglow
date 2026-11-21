import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { requestAuth } from '../store/auth';
import { AccountChip } from '../ui/AccountChip';
import { AuthGate } from '../ui/AuthGate';
import { Ambient } from '../ui/Ambient';
import { LiquidGlass } from '../ui/glass/LiquidGlass';
import { useT } from '../i18n';
import { LanguagePicker } from '../ui/LanguagePicker';
import { ThemeToggle } from '../ui/ThemeToggle';

export function Layout() {
  const t = useT();
  const navigate = useNavigate();
  // soft gate: offer sign-in before the archive, never block it
  const toArchive = (e: React.MouseEvent) => {
    e.preventDefault();
    void requestAuth('archive').then(() => navigate('/archive'));
  };
  const link = ({ isActive }: { isActive: boolean }) =>
    `whitespace-nowrap rounded-full px-2.5 py-2 transition sm:px-4 ${isActive ? 'bg-fg/15' : 'opacity-70 hover:opacity-100'}`;
  return (
    <div className="flex min-h-svh flex-col">
      <Ambient />
      <header className="sticky top-3 z-20 mx-auto flex w-fit justify-center px-3 sm:top-4">
        <LiquidGlass radius={999} depth={22} className="flex items-center gap-0.5 whitespace-nowrap p-1 text-[13px] sm:gap-1 sm:text-sm">
          <NavLink to="/" className="hidden px-3 font-display text-lg italic sm:inline sm:px-4">Afterglow</NavLink>
          <NavLink to="/" end className={link}>{t('nav.new')}</NavLink>
          <NavLink to="/archive" onClick={toArchive} className={link}>{t('nav.archive')}</NavLink>
          <NavLink to="/pro" className={link}>
            <span className="text-amber-500">✦</span> {t('nav.pro')}
          </NavLink>
          <AccountChip />
          <LanguagePicker />
          <ThemeToggle />
        </LiquidGlass>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-16 pt-10 sm:pt-14">
        <Outlet />
      </main>
      <AuthGate />
      <footer className="pb-6 pt-4 text-center text-xs tracking-[0.2em] opacity-45">
        {t('footer.made')} <span className="font-display text-sm italic tracking-normal opacity-100">PlasmaCore™</span>
      </footer>
    </div>
  );
}
