/**
 * Which venues' menus to load, as the web decides it with the server's product
 * catalog (Storefront/SearchProducts for a search, GetOutletsByTag for a tag).
 * The catalog only narrows what is loaded: the items shown are still the
 * menus' own, filtered on the phone. When the catalog can't answer (failed,
 * or `available: false`), every venue loads, as before.
 */
import { decodeMerchantId } from '../../services/remote/mappers/common';
import type { CategoryVenue } from './api/merchantsApi';

export type CatalogOutlet = { storeRequestID: number; storeOutletID: number };
export type CatalogOutlets = { available: boolean; outlets: readonly CatalogOutlet[] };

/** Where one catalog question stands. */
export type CatalogAnswer = { status: 'loading' } | { status: 'failed' } | { status: 'answered'; catalog: CatalogOutlets };

/** A venue as the catalog knows it: its store, its outlet (0 for none), its name. */
export type CatalogVenue = { storeRequestID: number; outletID: number; name: string };

/** The search term as the catalog is asked it: trimmed and lowercased. */
export const catalogTerm = (term: string) => term.trim().toLowerCase();

/**
 * Whether the catalog lets a venue's menu load: it names the outlet
 * ("<store>-<outlet>"), or the venue has no outlet and it names the store, or
 * (for a search only) the venue's name has the term, which the catalog
 * doesn't check.
 */
export function outletPasses(catalog: CatalogOutlets, venue: CatalogVenue, term?: string): boolean {
  const named = catalog.outlets.some(
    outlet =>
      outlet.storeRequestID === venue.storeRequestID &&
      (outlet.storeOutletID === venue.outletID || venue.outletID === 0),
  );
  const wanted = term ? catalogTerm(term) : '';
  return named || (wanted !== '' && venue.name.toLowerCase().includes(wanted));
}

/** What to load: every venue, nothing yet, or the venues that pass. */
export type CatalogGate = 'all' | 'wait' | ((venue: CatalogVenue) => boolean);

/**
 * The search and the tag each narrow on their own answer; a venue must pass
 * both. An answer still on its way holds every load back, so the menus are
 * not all fetched first. One that failed or isn't available narrows nothing.
 */
export function catalogGate({
  term,
  search,
  tag,
  tagged,
}: {
  term: string;
  search: CatalogAnswer | null;
  tag: string | null;
  tagged: CatalogAnswer | null;
}): CatalogGate {
  const wanted = catalogTerm(term);
  const asked = [wanted ? search : null, tag ? tagged : null];
  if (asked.some(answer => answer?.status === 'loading')) {
    return 'wait';
  }
  const usable = (answer: CatalogAnswer | null) =>
    answer?.status === 'answered' && answer.catalog.available ? answer.catalog : null;
  const bySearch = wanted ? usable(search) : null;
  const byTag = tag ? usable(tagged) : null;
  if (!bySearch && !byTag) {
    return 'all';
  }
  return venue =>
    (!bySearch || outletPasses(bySearch, venue, wanted)) && (!byTag || outletPasses(byTag, venue));
}

/** A category page's venue as the catalog knows it. */
export const catalogVenueOf = (venue: CategoryVenue): CatalogVenue => ({
  storeRequestID: venue.storeRequestID,
  outletID: decodeMerchantId(venue.merchant.id).outletID,
  name: `${venue.storeName} ${venue.outletName}`.trim(),
});

/**
 * Per venue: load its items, skip it (it counts as loaded and empty, so it is
 * hidden, and nothing is asked), or wait for the catalog first.
 */
export function venuePlan(venues: readonly CategoryVenue[], gate: CatalogGate): ('load' | 'skip' | 'wait')[] {
  return venues.map(venue => {
    if (gate === 'all' || gate === 'wait') {
      return gate === 'all' ? 'load' : 'wait';
    }
    return gate(catalogVenueOf(venue)) ? 'load' : 'skip';
  });
}
