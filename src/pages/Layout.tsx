import { NavLink, Outlet } from 'react-router-dom';
import { Ambient } from '../ui/Ambient';
import { LiquidGlass } from '../ui/glass/LiquidGlass';

export function Layout() {
  const link = ({ isActive }: { isActive: boolean }) =>
    `rounded-full px-4 py-2 transition ${isActive ? 'bg-white/15' : 'opacity-70 hover:opacity-100'}`;
  return (
    <div className="min-h-svh">
      <Ambient />
      <header className="sticky top-3 z-20 mx-auto flex w-fit justify-center px-3 sm:top-4">
        <LiquidGlass radius={999} depth={22} className="flex items-center gap-1 p-1 text-sm">
          <NavLink to="/" className="px-3 font-display text-lg italic sm:px-4">Afterglow</NavLink>
          <NavLink to="/" end className={link}>Архив</NavLink>
          <NavLink to="/new" className={link}>Новый день</NavLink>
        </LiquidGlass>
      </header>
      <main className="mx-auto max-w-5xl px-4 pb-24 pt-10 sm:pt-14">
        <Outlet />
      </main>
    </div>
  );
}
