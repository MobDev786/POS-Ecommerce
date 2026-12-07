import { migrateBasket, type BasketState } from '../features/basket/basketSlice';
import {
  migrateCheckout,
  type OrdersInProgressState,
} from '../features/ordersInProgress/ordersInProgressSlice';

type Persisted =
  | { basket?: BasketState; checkout?: unknown; ordersInProgress?: OrdersInProgressState; [key: string]: unknown }
  | undefined;

/**
 * Brings a saved state up to date when the app starts. Each step is safe to
 * run on state that is already current.
 * - Basket lines gain their store (several stores per basket).
 * - A checkout saved by the single-checkout version becomes orders in
 *   progress, added to those already saved, never twice.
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
    next = { ...rest, ordersInProgress: { orders: [...saved, ...carried] } } as unknown as S;
  }
  return next;
}
