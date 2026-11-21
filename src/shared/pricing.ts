// One source of truth for the Pro price — used by the /pro page and by /api/checkout.
export const PRO_PRICE_CENTS = 949; // launch price
export const PRO_FULL_PRICE_CENTS = 1899;
export const LAUNCH_ENDS_ISO = '2026-12-31T23:59:59+05:00';

export const isLaunch = (now = Date.now()) => now < new Date(LAUNCH_ENDS_ISO).getTime();
export const currentProCents = (now = Date.now()) => (isLaunch(now) ? PRO_PRICE_CENTS : PRO_FULL_PRICE_CENTS);
