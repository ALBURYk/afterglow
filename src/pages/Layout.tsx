import { NavLink, Outlet } from 'react-router-dom';
import { LiquidGlass } from '../ui/glass/LiquidGlass';

export function Layout() {
  const link = ({ isActive }: { isActive: boolean }) =>
    `px-4 py-2 rounded-full transition ${isActive ? 'bg-white/15' : 'opacity-70 hover:opacity-100'}`;
  return (
    <div className="min-h-svh">
      <header className="sticky top-4 z-10 mx-auto flex w-fit justify-center px-4">
        <LiquidGlass className="flex items-center gap-1 p-1 text-sm">
          <span className="px-4 font-display text-lg italic">Afterglow</span>
          <NavLink to="/" end className={link}>Архив</NavLink>
          <NavLink to="/new" className={link}>Новый день</NavLink>
        </LiquidGlass>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-12">
        <Outlet />
      </main>
    </div>
  );
}
