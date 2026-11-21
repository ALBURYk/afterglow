import { useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ElementType, type ReactNode } from 'react';

// Liquid Glass for the interface only (never for the memories themselves).
// Chromium: real refraction — an SVG lens map (feImage → feDisplacementMap) used inside backdrop-filter.
// Safari / Firefox: backdrop-filter url() is not rendered there → blur + saturate fallback.

const supportsRefraction = (() => {
  if (typeof navigator === 'undefined') return false;
  const brands = (navigator as Navigator & { userAgentData?: { brands?: { brand: string }[] } }).userAgentData?.brands;
  const coarse = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
  // phones: the blur fallback is much cheaper than an SVG displacement in backdrop-filter
  return !coarse && !!brands?.some((b) => /Chromium|Google Chrome|Microsoft Edge/.test(b.brand));
})();

/** Displacement map of a rounded lens: neutral in the middle, bending light near the rim. */
function lensMap(w: number, h: number, radius: number, rim: number): string {
  const W = Math.max(8, Math.round(w / 2));
  const H = Math.max(8, Math.round(h / 2));
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(W, H);
  const r = Math.min(radius / 2, W / 2, H / 2);
  const t = Math.max(2, rim / 2);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      // signed distance to the rounded rect border (negative inside)
      const px = x + 0.5 - W / 2, py = y + 0.5 - H / 2;
      const qx = Math.abs(px) - (W / 2 - r), qy = Math.abs(py) - (H / 2 - r);
      const ox = Math.max(qx, 0), oy = Math.max(qy, 0);
      const d = Math.hypot(ox, oy) + Math.min(Math.max(qx, qy), 0) - r;
      const k = Math.max(0, 1 + d / t); // 0 deep inside → 1 at the rim
      // inward normal
      let nx = 0, ny = 0;
      if (ox > 0 || oy > 0) { const l = Math.hypot(ox, oy) || 1; nx = (ox / l) * Math.sign(px); ny = (oy / l) * Math.sign(py); }
      else if (qx > qy) nx = Math.sign(px);
      else ny = Math.sign(py);
      const s = k * k;
      const i = (y * W + x) * 4;
      img.data[i] = 128 - nx * s * 127;
      img.data[i + 1] = 128 - ny * s * 127;
      img.data[i + 2] = 128;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c.toDataURL();
}

type Props<T extends ElementType> = {
  as?: T;
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
  /** corner radius in px (for the lens map) */
  radius?: number;
  /** refraction strength */
  depth?: number;
  /** subtle tint under the content, e.g. the day's color */
  tint?: string;
  interactive?: boolean;
  /** extra frosting (px of blur) for panels with long text */
  frost?: number;
} & Omit<React.ComponentPropsWithoutRef<T>, 'as' | 'children' | 'className' | 'style'>;

export function LiquidGlass<T extends ElementType = 'div'>({
  as,
  children,
  className = '',
  style,
  radius = 28,
  depth = 38,
  tint,
  interactive = false,
  frost = 1.5,
  ...rest
}: Props<T>) {
  const Tag = (as ?? 'div') as ElementType;
  const ref = useRef<HTMLElement>(null);
  const id = useId().replace(/:/g, '');
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);

  useLayoutEffect(() => {
    if (!supportsRefraction || !ref.current) return;
    const el = ref.current;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      setSize((s) => (s && Math.abs(s.w - r.width) < 2 && Math.abs(s.h - r.height) < 2 ? s : { w: r.width, h: r.height }));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const map = useMemo(
    () => (size && size.w >= 4 ? lensMap(size.w, size.h, radius, Math.min(28, Math.min(size.w, size.h) * 0.35)) : null),
    [size, radius],
  );

  const onMove = (e: React.PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--lg-x', `${((e.clientX - r.left) / r.width) * 100}%`);
    e.currentTarget.style.setProperty('--lg-y', `${((e.clientY - r.top) / r.height) * 100}%`);
  };

  const backdrop = map ? `url(#lg-${id}) blur(${frost}px) saturate(170%) brightness(1.05)` : `blur(${Math.max(18, frost)}px) saturate(170%)`;

  return (
    <Tag
      ref={ref}
      className={`lg relative isolate ${interactive ? 'lg-interactive' : ''} ${className}`}
      style={{ ...style, borderRadius: radius, ['--lg-tint' as string]: tint, backdropFilter: backdrop, WebkitBackdropFilter: 'blur(18px) saturate(170%)' }}
      onPointerMove={interactive ? onMove : undefined}
      {...rest}
    >
      {map && size && (
        <svg width="0" height="0" aria-hidden className="pointer-events-none absolute">
          <filter id={`lg-${id}`} x="0" y="0" width={size.w} height={size.h} filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
            <feImage href={map} x="0" y="0" width={size.w} height={size.h} preserveAspectRatio="none" result="map" />
            <feDisplacementMap in="SourceGraphic" in2="map" scale={depth} xChannelSelector="R" yChannelSelector="G" />
          </filter>
        </svg>
      )}
      {children}
    </Tag>
  );
}

export function GlassButton({ className = '', children, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <LiquidGlass as="button" radius={999} depth={24} interactive className={`px-6 py-3 transition active:scale-[0.97] disabled:opacity-35 disabled:pointer-events-none ${className}`} {...rest}>
      {children}
    </LiquidGlass>
  );
}
