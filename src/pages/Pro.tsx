import { motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useT, type Key } from '../i18n';
import { authEnabled, authFetch, requestAuth, useUser } from '../store/auth';
import { LAUNCH_ENDS_ISO, PRO_FULL_PRICE_CENTS, PRO_PRICE_CENTS } from '../shared/pricing';
import { cloudEnabled, redeemPromo, type PromoResult } from '../store/cloud';
import { PLAN_LIMITS, refreshQuota, usePlan, useQuota } from '../store/quota';
import { GlassButton, LiquidGlass } from '../ui/glass/LiquidGlass';

// Launch offer: honest only while the full price really applies after this date.
const PRICE = PRO_PRICE_CENTS / 100;
const FULL_PRICE = PRO_FULL_PRICE_CENTS / 100;
const LAUNCH_ENDS = new Date(LAUNCH_ENDS_ISO);

const money = (n: number, locale: string) => new Intl.NumberFormat(locale, { style: 'currency', currency: 'USD' }).format(n);

function useCountdown(to: Date) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);
  const ms = Math.max(0, to.getTime() - now);
  return { d: Math.floor(ms / 864e5), h: Math.floor(ms / 36e5) % 24, m: Math.floor(ms / 6e4) % 60, over: ms === 0 };
}

function Feature({ children, accent }: { children: React.ReactNode; accent?: boolean }) {
  return (
    <li className="flex gap-3 text-sm leading-snug">
      <span className={accent ? 'text-amber-500' : 'opacity-50'}>{accent ? '✦' : '·'}</span>
      <span className={accent ? '' : 'opacity-80'}>{children}</span>
    </li>
  );
}

/** Pro by promo code: each code works for a limited number of people (checked atomically in Supabase). */
function PromoCode({ k, locale }: { k: (key: string, vars?: Record<string, string | number>) => string; locale: string }) {
  const user = useUser();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<PromoResult | null>(null);

  const apply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || busy) return;
    setBusy(true);
    try {
      if (authEnabled && !user) await requestAuth('manual');
      let r = await redeemPromo(code);
      if (r.status === 'signin') {
        await new Promise((res) => setTimeout(res, 1500)); // the cloud session opens right after Google sign-in
        r = await redeemPromo(code);
      }
      setResult(r);
      if (r.status === 'ok' || r.status === 'already') await refreshQuota(true);
    } finally {
      setBusy(false);
    }
  };

  const date = result?.pro_until ? new Date(result.pro_until).toLocaleDateString(locale, { day: 'numeric', month: 'long' }) : '';
  const good = result?.status === 'ok' || result?.status === 'already';
  return (
    <LiquidGlass radius={22} className="mx-auto max-w-md p-5">
      <form onSubmit={apply} className="space-y-3">
        <label htmlFor="promo" className="block text-center text-sm opacity-70">
          {k('promo.title')}
        </label>
        <div className="flex gap-2">
          <input
            id="promo"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder={k('promo.placeholder')}
            maxLength={40}
            autoComplete="off"
            spellCheck={false}
            className="min-w-0 flex-1 rounded-full border border-fg/15 bg-transparent px-4 py-2 text-sm tracking-widest outline-none placeholder:text-fg/35 placeholder:tracking-normal focus:border-amber-400/60"
          />
          <GlassButton type="submit" disabled={busy || !code.trim()} className="px-5 text-sm">
            {busy ? '…' : k('promo.apply')}
          </GlassButton>
        </div>
        {result && (
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className={`text-center text-sm ${good ? '' : 'opacity-75'}`}>
            {k(`promo.${result.status}`, { date })}
          </motion.p>
        )}
      </form>
    </LiquidGlass>
  );
}

/** Free vs Pro. Pay with Stripe Checkout (card entered on Stripe, never here); Pro = active subscription or invitation. */
export function Pro() {
  const t = useT();
  const plan = usePlan();
  const proUntil = useQuota()?.proUntil;
  const user = useUser();
  const left = useCountdown(LAUNCH_ENDS);
  const [soon, setSoon] = useState(false);
  const [busy, setBusy] = useState(false);
  const [params, setParams] = useSearchParams();
  const [thanks, setThanks] = useState(false);

  // back from Stripe: ask the server (and Stripe) again until Pro is on
  useEffect(() => {
    if (params.get('paid') !== '1') return;
    let alive = true;
    (async () => {
      for (let i = 0; i < 6 && alive; i++) {
        const q = await refreshQuota(true);
        if (q?.plan === 'pro') {
          setThanks(true);
          break;
        }
        await new Promise((r) => setTimeout(r, 2000));
      }
      if (alive) setParams({}, { replace: true });
    })();
    return () => {
      alive = false;
    };
  }, [params, setParams]);
  const L = PLAN_LIMITS;
  const date = LAUNCH_ENDS.toLocaleDateString(t.locale, { day: 'numeric', month: 'long' });
  const price = left.over ? FULL_PRICE : PRICE;

  const getPro = async () => {
    if (authEnabled && !user) {
      await requestAuth('manual');
      await refreshQuota();
    }
    setBusy(true);
    try {
      const r = await authFetch('/api/checkout', { method: 'POST' });
      const body = (await r.json().catch(() => ({}))) as { url?: string };
      if (r.ok && body.url) {
        window.location.href = body.url; // Stripe Checkout
        return;
      }
      if (r.status === 401) void requestAuth('manual');
      setSoon(true); // payments not configured yet, or unavailable
    } finally {
      setBusy(false);
    }
  };

  const manage = async () => {
    const r = await authFetch('/api/portal', { method: 'POST' });
    const body = (await r.json().catch(() => ({}))) as { url?: string };
    if (body.url) window.location.href = body.url;
  };

  const k = (key: string, vars?: Record<string, string | number>) => t(key as Key, vars);

  return (
    <section className="mx-auto max-w-4xl space-y-10">
      <header className="space-y-4 text-center">
        <p className="text-xs uppercase tracking-[0.3em] opacity-60">{k('pro.kicker')}</p>
        <h1 className="font-display text-5xl leading-tight sm:text-6xl">{k('pro.title')}</h1>
        {!left.over && (
          <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="inline-flex flex-wrap items-center justify-center gap-2 text-sm">
            <span className="rounded-full bg-amber-400/25 px-3 py-1 font-medium">
              {k('pro.launch', { date })}
            </span>
            <span className="opacity-60">{k('pro.left', { d: left.d, h: left.h, m: left.m })}</span>
          </motion.div>
        )}
      </header>

      <div className="grid gap-6 md:grid-cols-2">
        {/* Free */}
        <LiquidGlass radius={28} className="flex flex-col gap-6 p-7">
          <div>
            <h2 className="font-display text-3xl">{k('pro.free')}</h2>
            <p className="mt-2 text-3xl font-medium">
              {money(0, t.locale)} <span className="text-sm font-normal opacity-60">{k('pro.month')}</span>
            </p>
          </div>
          <ul className="flex-1 space-y-3">
            <Feature>{k('pro.f.memoriesFree', { n: L.memories.free, g: L.memories.guest })}</Feature>
            <Feature>{k('pro.f.photos', { n: L.photos.free })}</Feature>
            <Feature>{k('pro.f.modes')}</Feature>
            <Feature>{k('pro.f.voice')}</Feature>
            <Feature>{k('pro.f.videoFree', { s: L.videoSec.free })}</Feature>
          </ul>
          {plan !== 'pro' && <p className="text-center text-xs uppercase tracking-[0.2em] opacity-50">{k('pro.current')}</p>}
        </LiquidGlass>

        {/* Pro */}
        <LiquidGlass radius={28} tint="var(--glass-hi)" className="relative flex flex-col gap-6 p-7 ring-1 ring-amber-300/40">
          <div>
            <h2 className="font-display text-3xl">
              {k('pro.pro')} <span className="text-amber-500">✦</span>
            </h2>
            <p className="mt-2 flex items-baseline gap-2 text-3xl font-medium">
              {money(price, t.locale)}
              {!left.over && <s className="text-base font-normal opacity-50">{money(FULL_PRICE, t.locale)}</s>}
              <span className="text-sm font-normal opacity-60">{k('pro.month')}</span>
            </p>
          </div>
          <ul className="flex-1 space-y-3">
            <Feature accent>{k('pro.f.memoriesPro', { n: L.memories.pro })}</Feature>
            <Feature accent>{k('pro.f.photos', { n: L.photos.pro })}</Feature>
            <Feature accent>{k('pro.f.effects')}</Feature>
            <Feature accent>{k('pro.f.videoPro', { s: L.videoSec.pro })}</Feature>
            <Feature accent>{k('pro.f.voicePro')}</Feature>
            <Feature>{k('pro.f.everything')}</Feature>
          </ul>
          {plan === 'pro' ? (
            <div className="space-y-2 text-center">
              <p className="font-display text-xl">{thanks ? k('pro.thanks') : k('pro.youArePro')}</p>
              {proUntil ? (
                <p className="text-sm opacity-70">{k('pro.until', { date: new Date(proUntil).toLocaleDateString(t.locale, { day: 'numeric', month: 'long' }) })}</p>
              ) : (
                <button onClick={manage} className="text-sm underline underline-offset-4 opacity-70 hover:opacity-100">
                  {k('pro.manage')}
                </button>
              )}
            </div>
          ) : (
            <GlassButton onClick={getPro} disabled={busy} className="w-full font-medium">
              {busy ? '…' : k('pro.cta', { price: money(price, t.locale) })}
            </GlassButton>
          )}
          {params.get('canceled') === '1' && plan !== 'pro' && <p className="text-center text-sm opacity-70">{k('pro.canceled')}</p>}
          {soon && plan !== 'pro' && (
            <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-center text-sm leading-relaxed opacity-80">
              {k('pro.soon')}
            </motion.p>
          )}
        </LiquidGlass>
      </div>

      {plan !== 'pro' && cloudEnabled && <PromoCode k={k} locale={t.locale} />}

      {!left.over && (
        <p className="text-center text-xs opacity-50">{k('pro.after', { date, full: money(FULL_PRICE, t.locale) })}</p>
      )}
    </section>
  );
}
