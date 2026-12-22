import { ORDERS_PAGE_SIZE, type CustomerOrder, type CustomerOrderPage } from './customerOrder';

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

/**
 * Whether there may be more orders. A page can hold fewer orders than its size
 * (seen live: 2 of 10 on page 1, hasMore), so a short first page says nothing:
 * page 2 is always asked for, and from then on the server's hasMore counts.
 */
export function historyHasMore(older: CustomerOrderPage | undefined): boolean {
  return older ? older.hasMore : true;
}

/**
 * Whether to load the next page without waiting for a scroll: too few orders
 * show for the list to reach its end, or the latest page added none (the list
 * did not grow, so scrolling would not ask again).
 */
export function loadsNextOnItsOwn(shown: number, lastAdded: number | undefined, hasMore: boolean): boolean {
  return hasMore && (shown < ORDERS_PAGE_SIZE || lastAdded === 0);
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
