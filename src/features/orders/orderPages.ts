import { ORDERS_PAGE_SIZE, type CustomerOrder, type CustomerOrderPage } from './customerOrder';

/**
 * My orders' older pages, as one growing list. Page 2 starts it again (after
 * a refresh); each later page adds the orders not already in it, since a new
 * order can push one from a page onto the next.
 */
export function appendOrderPage(current: CustomerOrderPage | undefined, next: CustomerOrderPage): CustomerOrderPage {
  if (!current || next.page <= 2) {
    return next;
  }
  const seen = new Set(current.orders.map(order => order.key));
  return { ...next, orders: [...current.orders, ...next.orders.filter(order => !seen.has(order.key))] };
}

/**
 * Whether scrolling on can load more. Before any older page, a full first
 * page means there may be more; after one, the server's word counts.
 */
export function historyHasMore(firstPageCount: number, older: CustomerOrderPage | undefined): boolean {
  return older ? older.hasMore : firstPageCount >= ORDERS_PAGE_SIZE;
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
