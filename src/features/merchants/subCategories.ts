import type { Merchant, Product } from '../../types';
import type { CategoryVenue } from './api/merchantsApi';

/** One circle in "Browse by category": an item tag, with a photo of an item that carries it ('' for none). */
export type SubCategory = { name: string; imageUrl: string };

/** A venue row; `items` is undefined while its items are still loading. */
export type VenueRow = { venue: CategoryVenue; items: readonly Product[] | undefined };

export type VenueView = { picked: string | null; query: string; sortAZ: boolean };

/** An item's tag names, trimmed, blanks dropped. */
export const tagNamesOf = (product: Product): string[] =>
  (product.tags ?? []).map(tag => tag.trim()).filter(Boolean);

/**
 * The sub-categories, as the web builds them: there is no API for them, so
 * they are every tag on the items loaded so far, once each, in the order
 * first found. Each shows the first photo found among the items with it;
 * `noPhoto` is the stand-in image an item without one carries.
 */
export function subCategoriesOf(rows: readonly VenueRow[], noPhoto = ''): SubCategory[] {
  const found = new Map<string, SubCategory>();
  for (const { items } of rows) {
    for (const product of items ?? []) {
      const photo = product.imageUrl && product.imageUrl !== noPhoto ? product.imageUrl : '';
      for (const name of tagNamesOf(product)) {
        const known = found.get(name);
        if (!known) {
          found.set(name, { name, imageUrl: photo });
        } else if (!known.imageUrl && photo) {
          known.imageUrl = photo;
        }
      }
    }
  }
  return [...found.values()];
}

/** Tag names compare as the web compares them: trimmed, any case, runs of spaces as one. */
const sameTag = (a: string, b: string) => {
  const norm = (value: string) => value.trim().toLowerCase().replace(/\s+/g, ' ');
  return norm(a) === norm(b);
};

const venueLabel = (venue: CategoryVenue) => `${venue.storeName} ${venue.outletName}`.trim().toLowerCase();

/**
 * The rows to show. Each keeps the items in the picked tag (if any) that match
 * the search — all of them when the venue's own name matches. A row still
 * loading stays; a loaded row left with no items is hidden.
 */
export function visibleVenues(rows: readonly VenueRow[], { picked, query, sortAZ }: VenueView): VenueRow[] {
  const term = query.trim().toLowerCase();
  const shown = rows.flatMap(row => {
    if (row.items === undefined) {
      return [row];
    }
    const venueMatches = term === '' || venueLabel(row.venue).includes(term);
    const items = row.items.filter(
      product =>
        (picked === null || tagNamesOf(product).some(name => sameTag(name, picked))) &&
        (venueMatches || product.name.toLowerCase().includes(term)),
    );
    return items.length > 0 ? [{ ...row, items }] : [];
  });
  return sortAZ ? [...shown].sort((a, b) => venueLabel(a.venue).localeCompare(venueLabel(b.venue))) : shown;
}

/** The header's counts: restaurants (one per store) and items, over loaded venues that have items. */
export function venueStats(rows: readonly VenueRow[]): { places: number; items: number } {
  const loaded = rows.filter(row => (row.items?.length ?? 0) > 0);
  return {
    places: new Set(loaded.map(row => row.venue.storeRequestID)).size,
    items: loaded.reduce((sum, row) => sum + (row.items?.length ?? 0), 0),
  };
}

/** Food venues never run out (their stock is not counted); a shop item with none left is shown greyed out. */
export const isUnavailable = (product: Product, merchant: Merchant): boolean =>
  merchant.kind !== 'restaurant' && (product.stock ?? 0) <= 0;
