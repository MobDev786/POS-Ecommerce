/** After a call, the button rests for a minute — as on the web storefront. */
export const WAITER_COOLDOWN_MS = 60 * 1000;

/** Whole seconds until another call is allowed; a part second counts as one. */
export const waiterSecondsLeft = (until: number, now: number): number =>
  until > now ? Math.ceil((until - now) / 1000) : 0;
