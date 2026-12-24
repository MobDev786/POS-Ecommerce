import type {
  Category,
  CategoryId,
  Chain,
  ChainDetail,
  ChainId,
  ChainLocation,
  HomeFeed,
  Merchant,
  MerchantId,
  MerchantKind,
} from '../../../types';
import type { BusinessTypeDto, OutletDto, StoreDto } from '../dto';
import {
  CATEGORY_TILES,
  HERO_PROMOTIONS,
  QUICK_PROMOTIONS,
  RESTAURANT_BUSINESS_TYPES,
} from '../staticContent';
import { encodeMerchantId, text, toMoney } from './common';
import { t } from '../../../i18n/setup';
import { openingStatus, timingsForOutlet } from '../../../features/checkout/openingHours';

/**
 * Turns the backend's store/outlet records into the storefront's merchants.
 *
 * The API models a business and its branches; the app models a place you can
 * order from, which is a branch. Everything that shapes a merchant card but
 * the API does not return yet — rating, delivery window, fees — is defaulted
 * here and marked, so there is one place to delete when it starts arriving.
 */

/** Defaults standing in for fields the storefront API does not return yet. */
const DEFAULTS = {
  rating: 4.8,
  deliveryMinMinutes: 20,
  deliveryMaxMinutes: 30,
  deliveryFee: toMoney(0),
  minOrder: toMoney(10),
} as const;

/**
 * Anything not known to be a food business is browsed as a market: a product
 * grid renders a catalogue of any kind sensibly, while a menu layout does not.
 */
export const kindForBusinessType = (businessTypeID: number | undefined): MerchantKind =>
  RESTAURANT_BUSINESS_TYPES.includes(Number(businessTypeID)) ? 'restaurant' : 'market';

/**
 * The business types a category page asks for. As on the web, Restaurant and
 * Café & Food Truck are one food category: either page lists both. Any other
 * category is its own; none (or a bad id) means every type.
 */
export function categoryBusinessTypes(businessTypeID: number | undefined): readonly number[] {
  if (businessTypeID === undefined || !Number.isInteger(businessTypeID) || businessTypeID <= 0) {
    return [];
  }
  return RESTAURANT_BUSINESS_TYPES.includes(businessTypeID) ? RESTAURANT_BUSINESS_TYPES : [businessTypeID];
}

const isOpenOutlet = (outlet: OutletDto) => outlet.isActive !== false && outlet.isDelete !== true;

/**
 * Open = active on the platform and inside its opening hours right now, as of
 * when the list was loaded; the order itself is checked again at Place order.
 */
function openState(store: StoreDto, outlet: OutletDto): Pick<Merchant, 'isOpen' | 'closesAt' | 'opensAt' | 'opensToday'> {
  if (!isOpenOutlet(outlet)) {
    return { isOpen: false };
  }
  const status = openingStatus(timingsForOutlet(store.outletTimings, Number(outlet.storeOutletID ?? 0)), new Date());
  return status.open
    ? { isOpen: true, closesAt: status.closesAt }
    : { isOpen: false, opensAt: status.opensAt, opensToday: status.opensToday };
}

/** The outlet's own cover, else its thumbnail; empty when it has neither. */
const outletCover = (outlet: OutletDto) => text(outlet.outletImageURL, text(outlet.outletThumbnailURL));

export function mapOutletToMerchant(store: StoreDto, outlet: OutletDto): Merchant {
  const businessTypeID = Number(store.businessTypeID ?? 0);
  const kind = kindForBusinessType(businessTypeID);

  const id = encodeMerchantId({
    businessTypeID,
    storeRequestID: Number(store.storeRequestID ?? store.storeID ?? 0),
    outletID: Number(outlet.storeOutletID ?? 0),
  }) as MerchantId;

  const storeName = text(store.storeName, 'Store');
  const outletName = text(outlet.outletName);
  const city = text(outlet.storeCityName);

  return {
    id,
    kind,
    // "Store – Outlet", as the web names a branch; the store alone when the
    // outlet has no name.
    name: outletName ? `${storeName} – ${outletName}` : storeName,
    tagline: text(outlet.storeAddress, city || t('app.fallback.deliveringNear')),
    // Empty when the outlet has no picture: the image shows the Buzztill logo.
    imageUrl: outletCover(outlet),
    ...(text(outlet.outletThumbnailURL) ? { logoUrl: text(outlet.outletThumbnailURL) } : {}),
    rating: DEFAULTS.rating,
    deliveryFee: DEFAULTS.deliveryFee,
    deliveryMinMinutes: DEFAULTS.deliveryMinMinutes,
    deliveryMaxMinutes: DEFAULTS.deliveryMaxMinutes,
    minOrder: DEFAULTS.minOrder,
    ...openState(store, outlet),
    tags: city ? [city] : [],
  };
}

/**
 * An outlet page's pictures. Its menu call (GetAllStoresWithProducts) carries
 * none, so they come from the outlet's row in GetAllStoresWithOutlets. An
 * outlet not listed, or without pictures, leaves the merchant as it was.
 */
export function withOutletPictures(
  merchant: Merchant,
  stores: readonly StoreDto[],
  storeRequestID: number,
  outletID: number,
): Merchant {
  const outlet = stores
    .find(store => Number(store.storeRequestID ?? store.storeID) === storeRequestID)
    ?.outlets?.find(candidate => Number(candidate.storeOutletID) === outletID);
  const cover = outlet ? outletCover(outlet) : '';
  const logo = outlet ? text(outlet.outletThumbnailURL) : '';
  return cover || logo
    ? { ...merchant, ...(cover ? { imageUrl: cover } : {}), ...(logo ? { logoUrl: logo } : {}) }
    : merchant;
}

/** Every orderable outlet across every store, flattened. */
export function mapStoresToMerchants(stores: readonly StoreDto[]): Merchant[] {
  return stores.flatMap(store =>
    (store.outlets ?? []).filter(isOpenOutlet).map(outlet => mapOutletToMerchant(store, outlet)),
  );
}

/* ------------------------------- chains -------------------------------- */

/** A store with more than one branch is a brand on the storefront. */
const hasMultipleOutlets = (store: StoreDto) => (store.outlets ?? []).length > 1;

export const chainIdFor = (store: StoreDto): ChainId =>
  String(store.storeRequestID ?? store.storeID ?? '') as ChainId;

/** A brand's picture: the first of its outlets that has one, else '' (the Buzztill logo). */
function brandPicture(store: StoreDto, pick: (outlet: OutletDto) => string): string {
  for (const outlet of store.outlets ?? []) {
    const url = pick(outlet);
    if (url) {
      return url;
    }
  }
  return '';
}

export function mapStoreToChain(store: StoreDto): Chain {
  return {
    id: chainIdFor(store),
    name: text(store.storeName, 'Brand'),
    logoUrl: brandPicture(store, outlet => text(outlet.outletThumbnailURL, text(outlet.outletImageURL))),
    locationCount: (store.outlets ?? []).length || Number(store.totalOutlets ?? 0),
  };
}

export const mapStoresToChains = (stores: readonly StoreDto[]): Chain[] =>
  stores.filter(hasMultipleOutlets).map(mapStoreToChain);

const MAIN_OUTLET = 'Main Outlet';

export function mapStoreToChainDetail(store: StoreDto): ChainDetail {
  const locations: ChainLocation[] = (store.outlets ?? []).map(outlet => {
    const outletName = text(outlet.outletName, MAIN_OUTLET);

    return {
      merchant: mapOutletToMerchant(store, outlet),
      name: outletName,
      // Most outlets carry no address yet, and a blank line under a branch
      // name reads as a loading failure — the storefront's own fallback goes
      // here instead.
      address: text(outlet.storeAddress, text(outlet.storeCityName, t('app.fallback.greatFood'))),
      tag: outletName === MAIN_OUTLET ? 'Main outlet' : undefined,
    };
  });

  return {
    chain: mapStoreToChain(store),
    heroImageUrl: brandPicture(store, outletCover),
    description:
      'Discover nearby locations, compare delivery times and find the perfect spot for your next order.',
    locations,
  };
}

/* ------------------------------ home feed ------------------------------ */

/**
 * Assembles the home feed from one stores call.
 *
 * The rows are a presentation choice, not something the API ranks yet: the
 * fastest row is simply the openest, shortest-window merchants first.
 */
/**
 * The fixed tiles, used only when Storefront/GetBusinessTypes cannot be
 * reached — so a failed lookup costs the rail its accuracy, not the home feed.
 */
const FALLBACK_CATEGORIES: readonly Category[] = CATEGORY_TILES.map(tile => ({
  id: String(tile.businessTypeID) as CategoryId,
  slug: tile.slug,
  name: tile.name,
  kind: kindForBusinessType(tile.businessTypeID),
}));

const slugify = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

/**
 * A business type's slug in a link, as the web storefront builds its
 * /category/<slug> route: "Kids & Baby" -> "kids-baby".
 */
export const businessTypeSlug = (label: string): string => slugify(label);

/**
 * The category a /category/<part> link names: a numeric part is the business
 * type id, anything else the label's slug. Undefined when neither matches.
 */
export function findCategoryByLink<T extends { id: string; name: string }>(
  categories: readonly T[],
  part: string,
): T | undefined {
  let wanted: string;
  try {
    wanted = decodeURIComponent(part).trim().toLowerCase();
  } catch {
    return undefined;
  }
  if (!wanted) {
    return undefined;
  }
  if (/^\d+$/.test(wanted)) {
    return categories.find(category => category.id === String(Number(wanted)));
  }
  return categories.find(category => businessTypeSlug(category.name) === wanted);
}

/**
 * Storefront/GetBusinessTypes's list. It comes as `{ success, data: [...] }`
 * or as a bare array; `success: false`, a failure code or a list that is not
 * one is an error. Returns null for those, so the caller throws its own.
 */
export function readBusinessTypes(payload: unknown): BusinessTypeDto[] | null {
  if (Array.isArray(payload)) {
    return payload as BusinessTypeDto[];
  }
  const envelope = payload as { success?: unknown; data?: unknown } | null | undefined;
  if (!envelope || typeof envelope !== 'object' || envelope.success === false || !Array.isArray(envelope.data)) {
    return null;
  }
  return envelope.data as BusinessTypeDto[];
}

/**
 * The rail, from the tenant's business types, in the order the API lists them.
 * A category id IS the businessTypeID, so tapping a tile asks the stores
 * endpoint for exactly that type.
 */
export function mapBusinessTypesToCategories(types: readonly BusinessTypeDto[]): Category[] {
  return types
    .filter(type => Number.isFinite(Number(type.id)) && text(type.label))
    .map(type => {
      const id = Number(type.id);
      return {
        id: String(id) as CategoryId,
        // Suffixed with the id so two labels that slug alike stay distinct keys.
        slug: `${slugify(text(type.label)) || 'type'}-${id}`,
        name: text(type.label),
        kind: kindForBusinessType(id),
      };
    });
}

export function buildHomeFeed(
  stores: readonly StoreDto[],
  deliverTo: string,
  businessTypes?: readonly BusinessTypeDto[] | null,
): HomeFeed {
  const fromApi = businessTypes ? mapBusinessTypesToCategories(businessTypes) : [];
  const categories = fromApi.length > 0 ? fromApi : FALLBACK_CATEGORIES;

  const merchants = mapStoresToMerchants(stores);
  const restaurants = merchants.filter(merchant => merchant.kind === 'restaurant');
  const markets = merchants.filter(merchant => merchant.kind === 'market');

  const fastest = [...merchants]
    .filter(merchant => merchant.isOpen)
    .sort((a, b) => a.deliveryMaxMinutes - b.deliveryMaxMinutes)
    .slice(0, 8);

  /**
   * Popular, dinner and offers are four headings over one pool: the catalogue
   * ranks nothing and carries no offers, so each row is an ordering, not a
   * selection. They differ so the feed does not read as the same row four
   * times, and each becomes a real query the day the backend can rank.
   */
  const byName = (a: Merchant, b: Merchant) => a.name.localeCompare(b.name);
  const dinner = restaurants.filter(merchant => merchant.isOpen).sort(byName).slice(0, 10);
  const offers = [...restaurants].sort((a, b) => byName(b, a)).slice(0, 10);

  return {
    deliverTo,
    categories,
    heroPromotions: HERO_PROMOTIONS,
    quickPromotions: QUICK_PROMOTIONS,
    brands: mapStoresToChains(stores),
    popularRestaurants: restaurants.slice(0, 10),
    fastestDelivery: fastest,
    dinner,
    offers,
    markets: markets.slice(0, 10),
  };
}
