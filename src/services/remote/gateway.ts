import type { Session } from '../../features/auth/authSlice';
import type {
  SignInRequest,
  SignUpRequest,
  SignUpResult,
} from '../../features/auth/api/authApi';
import type { TableLink } from '../../features/dineIn/tableLink';
import type {
  SendTableOrderRequest,
  TableOrderResult,
  WaiterAlertRequest,
} from '../../features/dineIn/api/dineInApi';
import type {
  ChainDetail,
  MerchantDetail,
  MerchantId,
  MerchantKind,
  ProductId,
} from '../../types';
import type { CategoryVenue, VenueItems } from '../../features/merchants/api/merchantsApi';
import type { ApiRequest } from '../api/baseQuery';
import type {
  BusinessTypeDto,
  LoginDto,
  RecipeDto,
  StoreDto,
  StoresWithProductsDto,
  StoreWithProductsDto,
} from './dto';
import type {
  MenuCheckRequest,
  PaymentRequest,
  PlaceTransitRequest,
  PlacedTransit,
  SaveDeliveryRequest,
  StatusRequest,
} from '../../features/checkout/api/checkoutApi';
import { productUnavailable, type MenuSnapshot } from '../../features/checkout/menuCheck';
import type { ValidateRequest } from '../../features/checkout/preOrderChecks';
import { assertPromotionsValid, validationBody } from '../../features/checkout/promotions';
import {
  extractPromotionList,
  promotionsSuffix,
  type PromotionsRequest,
  type StoresPromotionsRequest,
} from '../../features/promotions/promotionEngine';
import { timingsForOutlet } from '../../features/checkout/openingHours';
import { env } from '../../config/env';
import { REMOTE } from './endpoints';
import { RemoteError, remoteRequest, unwrap } from './httpClient';
import { mapLoginToSession } from './mappers/auth';
import { mapProduct, mapStoreToMerchantDetail, mergeCataloguePages } from './mappers/catalogue';
import { categoryVenues, retriesMainOutlet, venueProducts } from './mappers/categoryPage';
import {
  decodeMerchantId,
  decodeProductId,
  encodeMerchantId,
  encodeProductId,
  stripIdSuffix,
  suffixId,
  toMoney,
} from './mappers/common';
import { mapRecipe } from './mappers/recipe';
import { mapDishCategories } from './mappers/dishCategories';
import { resolveRestaurant, type ResolvedRestaurant } from './mappers/dineIn';
import {
  assertTableOrderAccepted,
  assertWaiterCallAccepted,
  buildSalePayload,
  tableQuery,
  waiterAlertQuery,
} from './mappers/sale';
import { buildTableSalePayload, catalogueTaxes, tableOrderReference, tableOrderTableNumber, tableOrderTransitId } from './mappers/tableSale';
import {
  assertSellOk,
  parseSellBody,
  paymentBody,
  statusBody,
  transitOrderBody,
  transitOrderIdOf,
} from './mappers/orderCalls';
import { orderPageFromEnvelope, salesLogsBody, withBusinessTypes } from './mappers/salesLogs';
import { storeTypes } from './storeTypes';
import {
  buildHomeFeed,
  chainIdFor,
  mapStoresToChains,
  mapStoresToMerchants,
  categoryBusinessTypes,
  kindForBusinessType,
  mapBusinessTypesToCategories,
  mapStoreToChainDetail,
  readBusinessTypes,
  withOutletPictures,
} from './mappers/stores';
import { buildSearchEntries, searchCatalogue } from './mappers/search';
import { mapCatalogOutlets } from './mappers/catalogOutlets';
import { catalogTerm, outletPasses, type CatalogOutlets } from '../../features/merchants/catalogFilter';
import type { RemoteEndpoint } from './endpoints';
import { t } from '../../i18n/setup';

/**
 * The anti-corruption layer between the app and the POS backend.
 *
 * Screens and RTK Query endpoints ask for app-level resources — "home/feed",
 * "merchants/:id" — exactly as they do against the mock transport. This file
 * is the only place that knows those resources are assembled from RPC-style
 * POST endpoints with the backend's own field names. Swapping or reshaping an
 * endpoint therefore never reaches a screen.
 */

export type GatewayContext = {
  /** Bearer token for the signed-in customer, if there is one. */
  token: string | null;
};

type Handler = (request: ApiRequest, context: GatewayContext) => Promise<unknown>;

const PRODUCT_PAGE_SIZE = 100;

/** Items read per place on a category page: the web's carousel size. */
const CATEGORY_ITEMS_PER_PLACE = 12;

/** A ceiling on catalogue paging, so a backend that never says "done" cannot loop forever. */
const MAX_PRODUCT_PAGES = 20;

/** Where the user is ordering to. Replaced by the address book when it lands. */
const DEFAULT_DELIVER_TO = 'Valletta';

const param = (request: ApiRequest, key: string): string | undefined => {
  const value = (request.params as Record<string, unknown> | undefined)?.[key];
  return value === undefined || value === null ? undefined : String(value);
};

/* ----------------------------- store lookups ---------------------------- */

/**
 * No filter. The endpoint reads an empty list as "every type"; [0] would match
 * nothing, so "all" must never be sent as a zero id.
 */
const ALL_BUSINESS_TYPES: readonly number[] = [];

async function fetchStores(
  businessTypeIDs: readonly number[],
  context: GatewayContext,
): Promise<readonly StoreDto[]> {
  const envelope = await remoteRequest<StoreDto[]>({
    endpoint: REMOTE.stores.withOutlets,
    body: { businessTypeIDs },
    token: context.token,
  });

  const stores = unwrap(envelope, t('app.errors.storesFailed'));
  const list = Array.isArray(stores) ? stores : [];
  storeTypes.remember(list);
  return list;
}

/** Whether My orders has already asked for every store once this run, to learn their types. */
let learntEveryStore = false;

/**
 * The business types of the stores My orders names (they word its orders):
 * from what the store lists taught, and once a run every store when one is
 * not known yet. Never fails My orders: an unknown type keeps the food wording.
 */
async function knowStoreTypes(siteHashes: readonly string[], context: GatewayContext): Promise<void> {
  await storeTypes.load();
  if (learntEveryStore || storeTypes.unknown(siteHashes).length === 0) {
    return;
  }
  learntEveryStore = true;
  await fetchStores(ALL_BUSINESS_TYPES, context).catch(() => undefined);
}

async function fetchBusinessTypes(context: GatewayContext): Promise<readonly BusinessTypeDto[]> {
  // POST with no body, as the web sends it; guests may call it.
  const payload: unknown = await remoteRequest<BusinessTypeDto[]>({
    endpoint: REMOTE.stores.businessTypes,
    token: context.token,
  });

  const types = readBusinessTypes(payload);
  if (!types) {
    throw new RemoteError(502, t('app.errors.categoriesFailed'));
  }
  return types;
}

async function fetchStoreCatalogue(
  merchantId: MerchantId,
  page: number,
  context: GatewayContext,
  productPageSize = PRODUCT_PAGE_SIZE,
): Promise<StoresWithProductsDto['stores']> {
  const { businessTypeID, storeRequestID, outletID } = decodeMerchantId(merchantId);

  const envelope = await remoteRequest<StoresWithProductsDto>({
    endpoint: REMOTE.stores.withProducts,
    body: {
      businessTypeID,
      storeRequestID,
      outletID,
      currentPageNo: 1,
      pageSize: 20,
      productPageNo: page,
      productPageSize,
    },
    token: context.token,
  });

  const stores = unwrap(envelope, t('app.errors.menuFailed')).stores ?? [];
  storeTypes.remember(stores);
  return stores;
}

/** Every page of one outlet's catalogue, merged into one store record. */
async function fetchFullCatalogue(
  merchantId: MerchantId,
  context: GatewayContext,
): Promise<StoresWithProductsDto['stores']> {
  const pages: StoreWithProductsDto[] = [];
  for (let page = 1; page <= MAX_PRODUCT_PAGES; page += 1) {
    const store = (await fetchStoreCatalogue(merchantId, page, context))?.[0];
    if (!store) {
      break;
    }
    pages.push(store);
    if (!store.hasMoreProducts) {
      break;
    }
  }
  return pages.length > 0 ? [mergeCataloguePages(pages)] : [];
}

/**
 * A promise kept for `ttl` per key, shared while it is on its way; a failed
 * one is dropped at once so the next ask tries again.
 */
function keptFor<T>(ttl: number) {
  const kept = new Map<string, { at: number; value: Promise<T> }>();
  return (key: string, load: () => Promise<T>): Promise<T> => {
    const hit = kept.get(key);
    if (hit && Date.now() - hit.at < ttl) {
      return hit.value;
    }
    const value = load();
    const entry = { at: Date.now(), value };
    kept.set(key, entry);
    value.catch(() => {
      if (kept.get(key) === entry) {
        kept.delete(key);
      }
    });
    return value;
  };
}

/**
 * The store list and each outlet's whole catalogue, kept for a few minutes:
 * one search session types many terms, and each would otherwise refetch them.
 */
const SEARCH_CACHE_TTL_MS = 3 * 60_000;
const searchStores = keptFor<readonly StoreDto[]>(SEARCH_CACHE_TTL_MS);
const searchMenus = keptFor<StoresWithProductsDto['stores']>(SEARCH_CACHE_TTL_MS);

/** Every business type's id, for a search across all of them; kept ten minutes. */
const everyTypeId = keptFor<number[]>(10 * 60_000);
const allBusinessTypeIds = (context: GatewayContext) =>
  everyTypeId('all', async () =>
    (await fetchBusinessTypes(context)).map(type => Number(type.id)).filter(id => Number.isInteger(id) && id > 0),
  );

/** The catalog's answers, kept a minute per question, as the web keeps them. */
const CATALOG_TTL_MS = 60_000;
const catalogAnswers = keptFor<CatalogOutlets>(CATALOG_TTL_MS);
const NOT_AVAILABLE: CatalogOutlets = { available: false, outlets: [] };

/** Said once per call and reason a run, not on every keystroke. */
const warned = new Set<string>();
function warnOnce(name: string, reason: string) {
  if (!warned.has(`${name}:${reason}`)) {
    warned.add(`${name}:${reason}`);
    console.warn(`[catalog] ${name} ${reason}; loading every outlet instead`);
  }
}

/**
 * SearchProducts or GetOutletsByTag. It only narrows which menus load, so it
 * never fails a page: a failed call, a failure code or `available: false` all
 * read as "not available", and every outlet loads as before.
 */
function askCatalog(
  name: 'SearchProducts' | 'GetOutletsByTag',
  endpoint: RemoteEndpoint,
  body: Record<string, unknown>,
  context: GatewayContext,
): Promise<CatalogOutlets> {
  return catalogAnswers(`${name}:${JSON.stringify(body)}`, async () => {
    try {
      const envelope = await remoteRequest<unknown>({ endpoint, body, token: context.token });
      const catalog = mapCatalogOutlets(unwrap(envelope, name));
      if (!catalog.available) {
        warnOnce(name, 'says its catalog is not available');
      }
      return catalog;
    } catch (error) {
      warnOnce(name, `failed (${error instanceof Error ? error.message : String(error)})`);
      return NOT_AVAILABLE;
    }
  });
}

/** "4,20" → [4, 20]; anything else dropped. */
const typeIds = (value: string | undefined): number[] =>
  (value ?? '')
    .split(',')
    .map(Number)
    .filter(id => Number.isInteger(id) && id > 0);

/** GetEcommerceSalePromotionDetails for one outlet; active promotions only. */
async function outletPromotions(siteHash: string, outletId: number, context: GatewayContext) {
  const response = await remoteRequest<unknown>({
    endpoint: REMOTE.promotions.forOutlet,
    method: 'GET',
    suffix: promotionsSuffix(outletId, siteHash, id => suffixId(id)),
    token: context.token,
  });
  return extractPromotionList(response);
}

/* -------------------------------- handlers ------------------------------ */

const handlers: Record<string, Handler> = {
  'home/feed': async (_request, context) => {
    // The category rail has its own call (home/business-types), cached on its
    // own, so the feed's categories are only the fixed tiles promotions use.
    const stores = await fetchStores(ALL_BUSINESS_TYPES, context);
    return buildHomeFeed(stores, DEFAULT_DELIVER_TO);
  },

  /**
   * The category rail: Storefront/GetBusinessTypes, in the API's order. Home
   * and the category page share this one cached query.
   */
  'home/business-types': async (_request, context) =>
    mapBusinessTypesToCategories(await fetchBusinessTypes(context)),

  /** The home page's dish tiles. The web posts no body; a failed call hides the row. */
  'home/dish-categories': async (_request, context) => {
    const envelope = await remoteRequest<unknown>({
      endpoint: REMOTE.stores.dishCategories,
      token: context.token,
    });
    return mapDishCategories(unwrap(envelope, t('app.errors.categoriesFailed')));
  },

  merchants: async (request, context) => {
    const kind = param(request, 'kind') as MerchantKind | undefined;

    // A category id IS the backend's businessTypeID, so a tapped tile narrows
    // the request itself rather than being filtered client-side.
    const businessTypeID = Number(param(request, 'categoryId'));
    const hasCategory = Number.isInteger(businessTypeID) && businessTypeID > 0;
    const stores = await fetchStores(hasCategory ? [businessTypeID] : ALL_BUSINESS_TYPES, context);
    const merchants = mapStoresToMerchants(stores);

    // With a category asked for, the server has already narrowed it; the kind
    // filter would only re-apply the same rule.
    return !hasCategory && kind
      ? merchants.filter(merchant => merchant.kind === kind)
      : merchants;
  },

  /**
   * A category page, as the web shows it: its venues first, then each venue's
   * first items on their own ('venue-items'). The items' tags make the page's
   * "Browse by category" row; there is no API for sub-categories.
   */
  'category-venues': async (request, context) => {
    const stores = await fetchStores(categoryBusinessTypes(Number(param(request, 'categoryId'))), context);
    return categoryVenues(stores) satisfies CategoryVenue[];
  },

  /**
   * One venue's first items, or (full: 'true') its whole menu, every page: a
   * tag's items can sit anywhere in a menu, and no API returns just them.
   * A failure is an empty list: one venue never fails the page.
   */
  'venue-items': async (request, context): Promise<VenueItems> => {
    const merchantId = param(request, 'merchantId') as MerchantId;
    const soleOutlet = param(request, 'soleOutlet') === 'true';
    const full = param(request, 'full') === 'true';
    const { businessTypeID, storeRequestID, outletID } = decodeMerchantId(merchantId);
    const read = async (id: MerchantId) =>
      full
        ? (await fetchFullCatalogue(id, context))?.[0]
        : (await fetchStoreCatalogue(id, 1, context, CATEGORY_ITEMS_PER_PLACE))?.[0];

    try {
      let store = await read(merchantId);
      let products = store ? venueProducts(store, merchantId) : [];
      if (retriesMainOutlet(products.length, { soleOutlet, outletID })) {
        const main = await read(encodeMerchantId({ businessTypeID, storeRequestID, outletID: 0 }) as MerchantId);
        if (main) {
          store = main;
          products = venueProducts(main, merchantId);
        }
      }
      if (!store) {
        return { products };
      }
      const { isOpen, closesAt, opensAt, opensToday } = mapStoreToMerchantDetail(store, merchantId, outletID).merchant;
      return { hours: { isOpen, closesAt, opensAt, opensToday }, products };
    } catch {
      return { products: [] };
    }
  },

  chains: async (_request, context) => {
    const stores = await fetchStores(ALL_BUSINESS_TYPES, context);
    return mapStoresToChains(stores);
  },

  'chains/:id': async (request, context) => {
    const id = param(request, 'id');
    const stores = await fetchStores(ALL_BUSINESS_TYPES, context);
    const store = stores.find(candidate => chainIdFor(candidate) === id);

    if (!store) {
      throw new RemoteError(404, t('app.errors.brandNotFound'));
    }

    return mapStoreToChainDetail(store) satisfies ChainDetail;
  },

  'merchants/:id': async (request, context) => {
    const merchantId = param(request, 'id') as MerchantId;
    const { businessTypeID, storeRequestID, outletID } = decodeMerchantId(merchantId);
    // The menu call carries no outlet pictures; the outlets list does. Asked
    // side by side, and a failure there only costs the header its pictures.
    const [stores, listed] = await Promise.all([
      fetchFullCatalogue(merchantId, context),
      fetchStores(categoryBusinessTypes(businessTypeID), context).catch(() => []),
    ]);
    const store = stores?.[0];

    if (!store) {
      throw new RemoteError(404, t('app.errors.placeGone'));
    }

    const detail = mapStoreToMerchantDetail(store, merchantId, outletID);
    return {
      ...detail,
      merchant: withOutletPictures(detail.merchant, listed, storeRequestID, outletID),
    } satisfies MerchantDetail;
  },

  'products/:id': async (request, context) => {
    const { merchantId, productID } = decodeProductId(String(param(request, 'id')));

    const stores = await fetchStoreCatalogue(merchantId as MerchantId, 1, context);
    const product = (stores?.[0]?.productsByCategory ?? [])
      .flatMap(category => (category.products ?? []).map(item => ({ ...item, categoryID: item.categoryID ?? category.categoryID })))
      .find(candidate => stripIdSuffix(candidate.productID ?? '') === stripIdSuffix(productID));

    if (!product) {
      throw new RemoteError(404, t('app.errors.itemGone'));
    }

    // The catalogue endpoint carries no option groups, so the product sheet
    // renders without them until the backend exposes modifiers.
    return { product: mapProduct(product, merchantId as MerchantId), optionGroups: [] };
  },

  'products/:id/recipe': async (request, context) => {
    const { merchantId, productID } = decodeProductId(String(param(request, 'id')));
    const { outletID } = decodeMerchantId(merchantId as MerchantId);

    // One catalogue read gives the siteHash the call needs and the menu
    // prices an extra without its own extra price is charged at.
    const stores = await fetchStoreCatalogue(merchantId as MerchantId, 1, context);
    const store = stores?.[0];
    if (!store?.siteHash) {
      throw new RemoteError(502, t('app.errors.itemFailed'));
    }

    const menuPrices = new Map(
      (store.productsByCategory ?? [])
        .flatMap(category => category.products ?? [])
        .map(product => [stripIdSuffix(product.productID ?? ''), toMoney(product.retailPrice)]),
    );

    const envelope = await remoteRequest<RecipeDto | null>({
      endpoint: REMOTE.products.recipe,
      body: {
        productID: suffixId(stripIdSuffix(productID)),
        outletID: suffixId(outletID || Number(store.outlets?.[0]?.storeOutletID ?? 0)),
        siteHash: store.siteHash,
      },
      token: context.token,
    });

    // A plain product answers with no data: that is "no recipe", not a failure.
    return mapRecipe(envelope.data ?? null, id => menuPrices.get(id));
  },

  /**
   * The header search, across every business type. The catalog
   * (SearchProducts) says which outlets have matching products; only those,
   * and outlets whose name has the term, load their menus. When it can't
   * answer, every outlet's menu loads. The matching itself is the menus'.
   */
  search: async (request, context) => {
    const term = (param(request, 'q') ?? '').trim();
    if (!term) {
      return { stores: [] };
    }
    const [stores, catalog] = await Promise.all([
      searchStores('all', () => fetchStores(ALL_BUSINESS_TYPES, context)),
      allBusinessTypeIds(context).then(
        ids => askCatalog('SearchProducts', REMOTE.stores.searchProducts, { search: catalogTerm(term), businessTypeIDs: ids }, context),
        () => NOT_AVAILABLE,
      ),
    ]);
    const entries = await buildSearchEntries(
      stores,
      async merchantId => (await searchMenus(merchantId, () => fetchFullCatalogue(merchantId, context)))?.[0],
      catalog.available
        ? merchant => {
            const { storeRequestID, outletID } = decodeMerchantId(merchant.id);
            return outletPasses(catalog, { storeRequestID, outletID, name: merchant.name }, term);
          }
        : undefined,
    );
    return searchCatalogue(entries, term);
  },

  /** SearchProducts for a listing's search box: { search, types: "4,20" }. */
  'catalog/search': async (request, context) => {
    const search = catalogTerm(param(request, 'search') ?? '');
    if (!search) {
      return NOT_AVAILABLE;
    }
    return askCatalog(
      'SearchProducts',
      REMOTE.stores.searchProducts,
      { search, businessTypeIDs: typeIds(param(request, 'types')) },
      context,
    );
  },

  /** GetOutletsByTag for a listing's tag: { tag, types: "4,20" }. */
  'catalog/tag': async (request, context) => {
    const tag = (param(request, 'tag') ?? '').trim();
    if (!tag) {
      return NOT_AVAILABLE;
    }
    return askCatalog('GetOutletsByTag', REMOTE.stores.outletsByTag, { tag, businessTypeIDs: typeIds(param(request, 'types')) }, context);
  },

  // Step A of a table link: the web asks for the link's business type and 4
  // (Cafe & Food Truck), falling back to 20 (Restaurant); kept identical.
  'dine-in/resolve': async (request, context) => {
    const { link } = request.body as { link: TableLink };
    const envelope = await remoteRequest<unknown>({
      endpoint: REMOTE.stores.withOutlets,
      body: { businessTypeIDs: [link.businessTypeId || 20, 4] },
      token: context.token,
    });
    return resolveRestaurant(
      unwrap(envelope, t('app.dineIn.linkNotFound')),
      link,
    ) satisfies ResolvedRestaurant;
  },

  'dine-in/waiter-alert': async (request, context) => {
    const table = request.body as WaiterAlertRequest;
    const envelope = await remoteRequest<unknown>({
      endpoint: REMOTE.dineIn.waiterAlert,
      suffix: waiterAlertQuery(table),
      token: context.token,
    });
    assertWaiterCallAccepted(envelope);
    return { sent: true };
  },

  /**
   * The web's pre-order look at the menu: the whole outlet catalogue, fresh,
   * reduced to what the check needs. Off-menu products are kept (marked
   * unavailable) so a line whose product was taken off sale is reported.
   */
  'checkout/menu-check': async (request, context) => {
    const { merchantId } = request.body as MenuCheckRequest;
    const { businessTypeID, outletID } = decodeMerchantId(merchantId);
    const store = (await fetchFullCatalogue(merchantId, context))?.[0];

    if (!store) {
      throw new RemoteError(404, t('app.errors.placeGone'));
    }

    const products = (store.productsByCategory ?? [])
      .flatMap(category => category.products ?? [])
      .map(product => ({
        id: encodeProductId(merchantId, stripIdSuffix(product.productID ?? '')) as ProductId,
        price: toMoney(product.retailPrice),
        unavailable: productUnavailable(product, businessTypeID),
      }));

    return {
      products,
      timings: timingsForOutlet(store.outletTimings, outletID),
    } satisfies MenuSnapshot;
  },

  /** The basket store's promotions, as the web loads them at checkout. A read. */
  'promotions/list': async (request, context) => {
    const { siteHash, outletId } = request.body as PromotionsRequest;
    return outletPromotions(siteHash, outletId, context);
  },

  /** Every store in the basket, as the web loads them: one call per store. */
  'promotions/for-stores': async (request, context) => {
    const { stores } = request.body as StoresPromotionsRequest;
    const lists = await Promise.all(
      stores.map(store => outletPromotions(store.siteHash, store.outletId, context)),
    );
    return Object.fromEntries(stores.map((store, index) => [store.merchantId, lists[index]]));
  },

  'checkout/validate': async (request, context) => {
    const { lines, discounts } = request.body as ValidateRequest;
    const envelope = await remoteRequest<unknown>({
      endpoint: REMOTE.promotions.validate,
      body: validationBody(lines, id => suffixId(id), discounts),
      token: context.token,
    });
    assertPromotionsValid(envelope);
    return { valid: true };
  },

  /*
   * My orders: the signed-in customer's orders, as the web reads them. A read,
   * so it is live in every build.
   */
  /** One page of My orders (params.page, 1-based; the first by default). */
  'orders/history': async (request, context) => {
    if (!context.token) {
      throw new RemoteError(401, t('app.errors.signInForOrders'));
    }
    const page = Math.max(1, Math.floor(Number(param(request, 'page'))) || 1);
    const envelope = await remoteRequest<unknown>({
      endpoint: REMOTE.sales.logs,
      body: salesLogsBody(page),
      token: context.token,
    });
    const read = orderPageFromEnvelope(envelope, page);
    await knowStoreTypes(read.orders.map(order => order.siteHash), context);
    return withBusinessTypes(read, siteHash => storeTypes.typeOf(siteHash));
  },

  /**
   * Place order, as the web places it since the transit flow: the sale goes
   * into the store's transit tables only, with the payment and status the
   * POS will need. No sale, receipt or payment exists until the POS accepts.
   * With env.liveOrders off (dev) it is answered here instead: the body is
   * still built, so a payload error shows, but no order reaches a restaurant.
   */
  'orders/transit': async (request, context) => {
    const { siteHash, outletId, lines, discounts, promoCodeIDs, orderType } = request.body as PlaceTransitRequest;
    const outletEnc = suffixId(outletId);
    const sale = { ...buildSalePayload(lines, outletId, undefined, discounts), E_OutletID: outletEnc };
    const total = sale.AmountToPay;
    const figures = {
      subtotal: Number(sale.Products.reduce((sum, line) => sum + Number(line.UnitPrice || 0), 0).toFixed(2)),
      tax: Number(sale.TotalTax) || 0,
      discount: Number(sale.TotalDiscount) || 0,
    };
    const body = transitOrderBody({ sale, outletEnc, total, promoCodeIDs, savings: figures.discount, orderType });

    if (!env.liveOrders) {
      return { transitOrderId: 900000 + (Date.now() % 100000), outletEnc, total, ...figures } satisfies PlacedTransit;
    }
    const answer = parseSellBody(
      await remoteRequest<unknown>({
        endpoint: REMOTE.sales.placeTransit,
        suffix: `?sitehash=${encodeURIComponent(siteHash)}`,
        body,
        token: context.token,
      }),
    );
    return { transitOrderId: transitOrderIdOf(answer), outletEnc, total, ...figures } satisfies PlacedTransit;
  },

  'orders/delivery': async (request, context) => {
    const { salesOrderID, delivery } = request.body as SaveDeliveryRequest;
    const body = { ...delivery, salesOrderID };
    if (!env.liveOrders) {
      return { saved: true };
    }
    try {
      const envelope = await remoteRequest<unknown>({ endpoint: REMOTE.delivery.save, body, token: context.token });
      if (envelope.msgCode !== 'GENERAL_SUCCESS') {
        throw new RemoteError(400, envelope.msgDescription || t('app.checkout.deliveryNotSaved'));
      }
      return { saved: true };
    } catch (error) {
      return { saved: false, message: (error as Error)?.message || t('app.checkout.deliveryNotSaved') };
    }
  },

  'orders/payment': async (request, context) => {
    const { siteHash, salesOrderID, total } = request.body as PaymentRequest;
    const body = paymentBody(salesOrderID, total);
    if (env.liveOrders) {
      const answer = await remoteRequest<unknown>({
        endpoint: REMOTE.sales.pay,
        suffix: `?sitehash=${encodeURIComponent(siteHash)}`,
        body,
        token: context.token,
      });
      assertSellOk(parseSellBody(answer), t('app.errors.paymentFailed'));
    }
    return { ok: true };
  },

  'orders/status': async (request, context) => {
    const { siteHash, order, statusId, promotions } = request.body as StatusRequest;
    const body = statusBody(order, statusId, undefined, promotions);
    if (env.liveOrders) {
      const answer = await remoteRequest<unknown>({
        endpoint: REMOTE.sales.setStatus,
        suffix: `?sitehash=${encodeURIComponent(siteHash)}`,
        body,
        token: context.token,
      });
      assertSellOk(parseSellBody(answer), t('app.errors.statusFailed'));
    }
    return { ok: true };
  },

  'dine-in/self-checkout': async (request, context) => {
    const { table, lines, discounts } = request.body as SendTableOrderRequest;
    // Each line's tax, read fresh from the outlet's catalogue as the web does.
    const store = (await fetchFullCatalogue(table.merchantId, context))?.[0];
    if (!store) {
      throw new RemoteError(404, t('app.errors.placeGone'));
    }
    const body = buildTableSalePayload(lines, table.outletId, catalogueTaxes(store), discounts);
    const total = Math.round(body.AmountToPay * 100);
    if (!env.liveOrders) {
      // Built as it would be sent, so a payload error still shows in dev.
      return { reference: 'DEV-TABLE', total } satisfies TableOrderResult;
    }
    const envelope = await remoteRequest<unknown>({
      endpoint: REMOTE.dineIn.selfCheckout,
      suffix: tableQuery(table),
      body,
      token: context.token,
    });
    // SelfCheckout answers {"success":true,"transitOrderId":40,"receiptCode":"40","tableName":"Table 5969"};
    // the POS later answers that transit id on the order hub.
    const reply = assertTableOrderAccepted(envelope);
    return {
      reference: tableOrderReference(reply),
      total,
      transitOrderId: tableOrderTransitId(reply),
      tableNumber: tableOrderTableNumber(reply),
      tax: body.TotalTax,
    } satisfies TableOrderResult;
  },

  'auth/sign-in': async request => {
    const { email, password } = request.body as SignInRequest;

    const envelope = await remoteRequest<LoginDto>({
      endpoint: REMOTE.auth.login,
      body: { loginName: email.trim(), userPassword: password, pageID: 'string', appKey: 0 },
      token: null,
    });

    const login = unwrap(envelope, 'Invalid email or password. Please try again.');

    if (!login.token) {
      throw new RemoteError(401, t('app.errors.noSession'));
    }

    return mapLoginToSession(login, email) satisfies Session;
  },

  'auth/sign-up': async request => {
    const { firstName, lastName, email, phone, password, acceptedTerms } =
      request.body as SignUpRequest;

    const envelope = await remoteRequest<string | number | string[]>({
      endpoint: REMOTE.auth.register,
      body: {
        FirstName: firstName.trim(),
        LastName: lastName.trim(),
        EmailAddress: email.trim(),
        PhoneNumber: phone.trim(),
        Password: password,
        isAgreementAccepted: acceptedTerms,
      },
      token: null,
    });

    // The backend answers 200 even when it refuses (e.g. email already taken),
    // so the code must be checked here — otherwise the refusal surfaces later
    // as a confusing "invalid email or password" from the sign-in below.
    // On success `data` is the new customer's id, e.g. "32".
    const customerId = unwrap(envelope, t('signupFlow.genericError'));

    // A validation refusal ALSO arrives as GENERAL_SUCCESS: `data` is then a
    // list of field errors and `msgDescription` holds the readable reason,
    // e.g. "Minimum length should be 8 characters in password". Only an id
    // means the account exists.
    if (Array.isArray(customerId) || !/^\d+$/.test(String(customerId).trim())) {
      throw new RemoteError(
        400,
        envelope.msgDescription?.trim() || t('app.errors.accountDetails'),
      );
    }

    // Registration does not return a session, so the new account is signed in
    // with the credentials just created. If that second call fails the account
    // still exists: report it as created, never as a failure the user would
    // retry (and then be told the email is taken).
    try {
      const session = (await handlers['auth/sign-in'](
        { url: 'auth/sign-in', body: { email, password } },
        { token: null },
      )) as Session;
      return { session } satisfies SignUpResult;
    } catch {
      return { session: null } satisfies SignUpResult;
    }
  },
};

/**
 * Resolves an app-level request to its handler, turning the id segment of a
 * templated route into a param — the same contract the mock transport uses,
 * so a request behaves identically against either.
 */
export function resolveGatewayHandler(
  request: ApiRequest,
): { handler: Handler; request: ApiRequest } | undefined {
  const direct = handlers[request.url];
  if (direct) {
    return { handler: direct, request };
  }

  // "<resource>/<id>" or "<resource>/<id>/<sub-resource>".
  const segments = request.url.split('/');
  if (segments.length === 2 || segments.length === 3) {
    const template = [segments[0], ':id', ...segments.slice(2)].join('/');
    const templated = handlers[template];
    if (templated) {
      return {
        handler: templated,
        request: { ...request, params: { ...request.params, id: segments[1] } },
      };
    }
  }

  return undefined;
}

export const kindOfBusinessType = kindForBusinessType;
