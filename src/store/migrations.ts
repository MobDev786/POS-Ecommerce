import { isSessionExpired, type AuthState } from '../features/auth/authSlice';
import {
  basketReducer,
  migrateBasket,
  storeLinesRemoved,
  type BasketState,
} from '../features/basket/basketSlice';
import { STATUS_REJECTED } from '../features/checkout/hubEvents';
import {
  migrateCheckout,
  type OrdersInProgressState,
} from '../features/ordersInProgress/ordersInProgressSlice';

type Persisted =
  | {
      auth?: AuthState;
      basket?: BasketState;
      checkout?: unknown;
      ordersInProgress?: OrdersInProgressState;
      [key: string]: unknown;
    }
  | undefined;

/**
 * Brings a saved state up to date when the app starts. Each step is safe to
 * run on state that is already current.
 * - Basket lines gain their store (several stores per basket).
 * - A checkout saved by the single-checkout version becomes orders in
 *   progress, added to those already saved, never twice. The old version
 *   kept the basket until the answer came, so the order's lines leave the
 *   basket now (unless it was rejected): they must not be ordered again.
 * - An order still waiting on the restaurant shows its plain number: "T-24"
 *   (the old transit prefix, read as "Table") becomes "24".
 * - An expired session is signed out: the server can't use it.
 */
export function migrateRoot<S extends Persisted>(state: S, now = Date.now()): S {
  if (!state) {
    return state;
  }
  let next: S = state.basket ? { ...state, basket: migrateBasket(state.basket) } : state;
  if (next && 'checkout' in next) {
    const { checkout, ...rest } = next as NonNullable<Persisted>;
    const saved = rest.ordersInProgress?.orders ?? [];
    const carried = migrateCheckout(checkout, now).filter(order => !saved.some(o => o.key === order.key));
    let basket = rest.basket;
    carried
      .filter(order => order.statusId !== STATUS_REJECTED && order.merchantId)
      .forEach(order => {
        basket = basket && basketReducer(basket, storeLinesRemoved({ merchantId: order.merchantId }));
      });
    next = { ...rest, ...(basket ? { basket } : {}), ordersInProgress: { orders: [...saved, ...carried] } } as unknown as S;
  }
  const orders = next?.ordersInProgress?.orders;
  if (orders?.some(order => /^T-\d+$/.test(order.receiptCode ?? ''))) {
    next = {
      ...next,
      ordersInProgress: {
        ...next!.ordersInProgress,
        orders: orders.map(order => (/^T-\d+$/.test(order.receiptCode ?? '') ? { ...order, receiptCode: order.receiptCode.slice(2) } : order)),
      },
    } as S;
  }
  if (next?.auth?.session && isSessionExpired(next.auth.session, now)) {
    next = { ...next, auth: { ...next.auth, session: null } };
  }
  return next;
}
