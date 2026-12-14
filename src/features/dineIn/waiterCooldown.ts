/** After a call, the button rests for 30 seconds while the waiter comes. */
export const WAITER_COOLDOWN_MS = 30 * 1000;

/**
 * How long after its timer a call still counts as this visit's: within it
 * the diner is asked to call again; after it, a fresh visit starts plain.
 */
export const WAITER_RECALL_WINDOW_MS = 30 * 60 * 1000;

/** Whole seconds until another call is allowed; a part second counts as one. */
export const waiterSecondsLeft = (until: number, now: number): number =>
  until > now ? Math.ceil((until - now) / 1000) : 0;

/** A call's timer ran out lately with no waiter yet: time to call again. */
export const waiterCallLapsed = (until: number, now: number): boolean =>
  until > 0 && now >= until && now - until < WAITER_RECALL_WINDOW_MS;
