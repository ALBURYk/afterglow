import type { ReactNode } from 'react';

/** Liquid Glass panel. Real refraction in phase 4; blur fallback for now. */
export function LiquidGlass({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`rounded-3xl border border-white/20 bg-white/10 backdrop-blur-xl backdrop-saturate-150 ${className}`}>
      {children}
    </div>
  );
}
