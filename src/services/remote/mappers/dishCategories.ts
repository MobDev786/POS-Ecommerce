import type { DishCategory } from '../../../types';
import type { DishCategoryDto } from '../dto';
import { text } from './common';

/** The web shows twelve at most. */
const MAX_DISH_CATEGORIES = 12;

const count = (value: number | string | undefined) => Number(value ?? 0) || 0;

/**
 * Storefront/GetDishCategories, as the web reads it: named entries only, in
 * the API's order, each name once (any case), twelve at most.
 */
export function mapDishCategories(data: unknown): DishCategory[] {
  if (!Array.isArray(data)) {
    return [];
  }
  const seen = new Set<string>();
  const dishes: DishCategory[] = [];
  for (const entry of data as DishCategoryDto[]) {
    const name = text(entry?.name);
    const key = name.toLowerCase().replace(/\s+/g, ' ');
    if (!name || seen.has(key)) {
      continue;
    }
    seen.add(key);
    dishes.push({
      name,
      storeCount: count(entry.storeCount),
      productCount: count(entry.productCount),
      imageUrl: text(entry.photo),
    });
  }
  return dishes.slice(0, MAX_DISH_CATEGORIES);
}
