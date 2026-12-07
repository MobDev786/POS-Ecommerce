import { migrateBasket, type BasketState } from '../features/basket/basketSlice';

type Persisted = { basket?: BasketState; [key: string]: unknown } | undefined;

/**
 * Brings a saved state up to date when the app starts. Each step is safe to
 * run on state that is already current.
 */
export function migrateRoot<S extends Persisted>(state: S): S {
  if (!state) {
    return state;
  }
  return state.basket ? { ...state, basket: migrateBasket(state.basket) } : state;
}
