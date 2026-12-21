import { spacing } from '../../theme';
import { fabBottom } from '../voiceOrder/voiceFab';

const TAB_ROUTES = new Set(['HomeTab', 'MarketsTab', 'OrdersTab', 'AccountTab']);

/** Whether the screen showing is one of the tabs (with the floating tab bar). */
export const isTabRoute = (name: string | undefined): boolean => name !== undefined && TAB_ROUTES.has(name);

/**
 * The offline banner's distance from the bottom of the screen: just above the
 * tab bar on a tab, and down by the navigation bar on a screen without one.
 */
export const bannerBottom = (onTab: boolean, metrics: { bottom: number; clearance: number }): number =>
  (onTab ? metrics.clearance : metrics.bottom) + spacing.sm;

type ApiQueries = { api: { queries: Record<string, { status: string } | undefined> } };

/** Whether any page is loading from the server right now. */
export const selectApiBusy = (state: ApiQueries): boolean =>
  Object.values(state.api.queries).some(query => query?.status === 'pending');

/** How long a refresh shows its skeleton at the least, so it doesn't flash. */
export const MIN_REFRESH_MS = 1000;

/**
 * A pull to refresh: asks the server again for everything on the screen and
 * settles when the slowest answer is in (or has failed), never sooner than
 * `minMs`.
 */
export async function refreshAll(refetchers: Array<() => unknown>, minMs = MIN_REFRESH_MS): Promise<void> {
  const calls = refetchers.map(refetch => Promise.resolve().then(refetch).catch(() => undefined));
  const atLeast = new Promise<void>(resolve => setTimeout(resolve, minMs));
  await Promise.all([Promise.allSettled(calls), atLeast]);
}

/** What floats at the bottom of the screen showing, under the banner. */
export type FloatingBars = { basketBar: boolean; ordersPill: boolean; orderCard: boolean };

/**
 * How much higher the banner sits so it never covers a bar floating at the
 * bottom: a store's basket bar and orders pill, or Home's order card (whose
 * height the caller gives).
 */
export function floatingAbove(route: string | undefined, bars: FloatingBars, orderCardHeight = 0): number {
  if (route === 'Merchant') {
    return fabBottom({ base: 0, basketBar: bars.basketBar, ordersPill: bars.ordersPill });
  }
  if (route === 'HomeTab' && bars.orderCard) {
    return orderCardHeight + spacing.md;
  }
  return 0;
}
