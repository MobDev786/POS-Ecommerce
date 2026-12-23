import type { DishCategory } from '../../../types';
import { field, text } from './common';

/** The web shows twelve at most. */
const MAX_DISH_CATEGORIES = 12;

const count = (value: unknown) => Number(value ?? 0) || 0;
const textOf = (value: unknown) => text(typeof value === 'string' ? value : '');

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
  for (const entry of data as unknown[]) {
    const name = textOf(field(entry, 'name'));
    const key = name.toLowerCase().replace(/\s+/g, ' ');
    if (!name || seen.has(key)) {
      continue;
    }
    seen.add(key);
    dishes.push({
      name,
      storeCount: count(field(entry, 'storeCount')),
      productCount: count(field(entry, 'productCount')),
      imageUrl: textOf(field(entry, 'photo')),
    });
  }
  return dishes.slice(0, MAX_DISH_CATEGORIES);
}
