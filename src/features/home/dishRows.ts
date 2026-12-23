import type { DishCategory } from '../../types';

/** Fewer than this and Home shows no categories at all, as the web. */
export const MIN_DISH_CATEGORIES = 3;
/** The first row's size; the rest (up to twelve in all) make "More categories". */
const FIRST_ROW = 6;

/**
 * Home's two category rows, as the web splits them: the first six under
 * "Categories" (after "Fastest delivery"), the seventh to twelfth under
 * "More categories" (after "Offers near you"). Both empty below three.
 */
export function dishRows(dishes: readonly DishCategory[]): { first: DishCategory[]; more: DishCategory[] } {
  if (dishes.length < MIN_DISH_CATEGORIES) {
    return { first: [], more: [] };
  }
  return { first: dishes.slice(0, FIRST_ROW), more: dishes.slice(FIRST_ROW, 12) };
}
