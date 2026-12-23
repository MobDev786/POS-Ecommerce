import { type CustomerOrder, type CustomerOrderPage } from './customerOrder';

/**
 * My orders' older pages, as one growing list. Page 2 starts it again (after
 * a refresh); each later page adds the orders not already in it, since a new
 * order can push one from a page onto the next.
 */
export function appendOrderPage(current: CustomerOrderPage | undefined, next: CustomerOrderPage): CustomerOrderPage {
  if (!current || next.page <= 2) {
    return { ...next, added: next.orders.length };
  }
  const seen = new Set(current.orders.map(order => order.key));
  const fresh = next.orders.filter(order => !seen.has(order.key));
  return { ...next, orders: [...current.orders, ...fresh], added: fresh.length };
}

/** Whether there are more orders, as the server says: the latest older page's hasMore, or the first page's. */
export function historyHasMore(first: CustomerOrderPage | undefined, older: CustomerOrderPage | undefined): boolean {
  return (older ?? first)?.hasMore ?? false;
}

/**
 * Whether to load the next page without waiting for a scroll: only when the
 * latest page added no new orders (the list did not grow, so reaching its end
 * would not ask again). Otherwise pages load as the list reaches its end.
 */
export function loadsNextOnItsOwn(lastAdded: number | undefined, hasMore: boolean): boolean {
  return hasMore && lastAdded === 0;
}

/** The list's share of a screen within which its end counts as reached (FlatList's onEndReachedThreshold). */
export const END_THRESHOLD = 0.5;

/** Whether the bottom of the screen is within END_THRESHOLD screens of the list's end. */
export function nearListEnd(offset: number, viewport: number, content: number): boolean {
  return offset + viewport >= content - viewport * END_THRESHOLD;
}

/** The page to ask for when the list reaches its end: 2 first, then the one after the last loaded. */
export const nextOlderPage = (older: CustomerOrderPage | undefined): number => (older?.page ?? 1) + 1;

/** The first page, then older orders not already on it. */
export function withOlderOrders(first: CustomerOrder[], older: CustomerOrderPage | undefined): CustomerOrder[] {
  if (!older) {
    return first;
  }
  const seen = new Set(first.map(order => order.key));
  return [...first, ...older.orders.filter(order => !seen.has(order.key))];
}
