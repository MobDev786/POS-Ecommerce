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
import type { CreateReservationRequest } from '../../features/reservations/api/reservationsApi';
import type {
  ChainDetail,
  MerchantDetail,
  MerchantId,
  MerchantKind,
  ProductId,
  Reservation,
  ReservationAvailability,
} from '../../types';
import type { ApiRequest } from '../api/baseQuery';
import type {
  BusinessTypeDto,
  ConfirmReservationDto,
  HoldReservationDto,
  LoginDto,
  RecipeDto,
  ReservationAvailabilityDto,
  StoreDto,
  StoresWithProductsDto,
  StoreWithProductsDto,
} from './dto';
import type {
  MenuCheckRequest,
  PaymentRequest,
  PlaceSaleRequest,
  PlacedSale,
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
import { mapStoreToMerchantDetail, mergeCataloguePages } from './mappers/catalogue';
import { decodeMerchantId } from './mappers/common';
import { resolveRestaurant, type ResolvedRestaurant } from './mappers/dineIn';
import { assertTableOrderAccepted, buildSalePayload, tableQuery } from './mappers/sale';
import {
  assertSellOk,
  helperBody,
  helperSalesOrderId,
  idNumber,
  parseSellBody,
  paymentBody,
  saveDeliveryBody,
  statusBody,
} from './mappers/orderCalls';
import { mapAvailability, seatingNameFor } from './mappers/reservations';
import { ordersFromEnvelope, SALES_LOGS_OUTLET } from './mappers/salesLogs';
import {
  buildHomeFeed,
  chainIdFor,
  mapStoresToChains,
  mapStoresToMerchants,
  kindForBusinessType,
} from './mappers/stores';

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

  const stores = unwrap(envelope, 'Unable to load stores right now.');
  return Array.isArray(stores) ? stores : [];
}

async function fetchBusinessTypes(context: GatewayContext): Promise<readonly BusinessTypeDto[]> {
  const envelope = await remoteRequest<BusinessTypeDto[]>({
    endpoint: REMOTE.stores.businessTypes,
    token: context.token,
  });

  const types = unwrap(envelope, 'Unable to load categories right now.');
  return Array.isArray(types) ? types : [];
}

async function fetchStoreCatalogue(
  merchantId: MerchantId,
  page: number,
  context: GatewayContext,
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
      productPageSize: PRODUCT_PAGE_SIZE,
    },
    token: context.token,
  });

  return unwrap(envelope, 'Unable to load this menu.').stores ?? [];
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

/** The outlet a reservation call needs its store's siteHash for. */
async function fetchSiteHash(
  merchantId: MerchantId,
  context: GatewayContext,
): Promise<{ siteHash: string; outletID: number; merchantName: string }> {
  const { storeRequestID, outletID } = decodeMerchantId(merchantId);
  const stores = await fetchStoreCatalogue(merchantId, 1, context);
  const store = stores?.[0];

  if (!store?.siteHash) {
    throw new RemoteError(502, 'This restaurant is not accepting bookings right now.');
  }

  return {
    siteHash: store.siteHash,
    outletID: outletID || Number(store.outlets?.[0]?.storeOutletID ?? 0),
    merchantName: store.storeName ?? `Store ${storeRequestID}`,
  };
}

/** GetEcommerceSalePromotionDetails for one outlet; active promotions only. */
async function outletPromotions(siteHash: string, outletId: number, context: GatewayContext) {
  const { suffixId } = await import('./mappers/common');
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
    // Fetched side by side. The rail is secondary to the feed, so a failed
    // business-types call falls back to the fixed tiles rather than failing home.
    const [stores, businessTypes] = await Promise.all([
      fetchStores(ALL_BUSINESS_TYPES, context),
      fetchBusinessTypes(context).catch(() => null),
    ]);
    return buildHomeFeed(stores, DEFAULT_DELIVER_TO, businessTypes);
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

  chains: async (_request, context) => {
    const stores = await fetchStores(ALL_BUSINESS_TYPES, context);
    return mapStoresToChains(stores);
  },

  'chains/:id': async (request, context) => {
    const id = param(request, 'id');
    const stores = await fetchStores(ALL_BUSINESS_TYPES, context);
    const store = stores.find(candidate => chainIdFor(candidate) === id);

    if (!store) {
      throw new RemoteError(404, 'Brand not found.');
    }

    const { mapStoreToChainDetail } = await import('./mappers/stores');
    return mapStoreToChainDetail(store) satisfies ChainDetail;
  },

  'merchants/:id': async (request, context) => {
    const merchantId = param(request, 'id') as MerchantId;
    const { outletID } = decodeMerchantId(merchantId);
    const stores = await fetchFullCatalogue(merchantId, context);
    const store = stores?.[0];

    if (!store) {
      throw new RemoteError(404, 'This place is no longer available.');
    }

    return mapStoreToMerchantDetail(store, merchantId, outletID) satisfies MerchantDetail;
  },

  'products/:id': async (request, context) => {
    const { decodeProductId, stripIdSuffix } = await import('./mappers/common');
    const { mapProduct } = await import('./mappers/catalogue');
    const { merchantId, productID } = decodeProductId(String(param(request, 'id')));

    const stores = await fetchStoreCatalogue(merchantId as MerchantId, 1, context);
    const product = (stores?.[0]?.productsByCategory ?? [])
      .flatMap(category => (category.products ?? []).map(item => ({ ...item, categoryID: item.categoryID ?? category.categoryID })))
      .find(candidate => stripIdSuffix(candidate.productID ?? '') === stripIdSuffix(productID));

    if (!product) {
      throw new RemoteError(404, 'This item is no longer on the menu.');
    }

    // The catalogue endpoint carries no option groups, so the product sheet
    // renders without them until the backend exposes modifiers.
    return { product: mapProduct(product, merchantId as MerchantId), optionGroups: [] };
  },

  'products/:id/recipe': async (request, context) => {
    const { decodeProductId, stripIdSuffix, suffixId, toMoney } = await import('./mappers/common');
    const { mapRecipe } = await import('./mappers/recipe');
    const { merchantId, productID } = decodeProductId(String(param(request, 'id')));
    const { outletID } = decodeMerchantId(merchantId as MerchantId);

    // One catalogue read gives the siteHash the call needs and the menu
    // prices an extra without its own extra price is charged at.
    const stores = await fetchStoreCatalogue(merchantId as MerchantId, 1, context);
    const store = stores?.[0];
    if (!store?.siteHash) {
      throw new RemoteError(502, 'This item could not be loaded right now.');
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

  search: async (request, context) => {
    const query = (param(request, 'q') ?? '').trim().toLowerCase();
    if (!query) {
      return { merchants: [], products: [] };
    }

    const stores = await fetchStores(ALL_BUSINESS_TYPES, context);
    const merchants = mapStoresToMerchants(stores).filter(merchant =>
      `${merchant.name} ${merchant.tagline}`.toLowerCase().includes(query),
    );

    // Product search needs a per-outlet catalogue call, so it stays out of
    // the first pass rather than fanning out one request per store.
    return { merchants: merchants.slice(0, 12), products: [] };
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
      unwrap(envelope, "We couldn't find the restaurant for this link. It may be old or mistyped."),
      link,
    ) satisfies ResolvedRestaurant;
  },

  'dine-in/waiter-alert': async (request, context) => {
    const table = request.body as WaiterAlertRequest;
    const envelope = await remoteRequest<unknown>({
      endpoint: REMOTE.dineIn.waiterAlert,
      suffix: tableQuery(table),
      token: context.token,
    });
    if (envelope.msgCode && envelope.msgCode !== 'GENERAL_SUCCESS') {
      throw new RemoteError(400, envelope.msgDescription?.trim() || 'Could not reach the restaurant.');
    }
    return { sent: true };
  },

  /**
   * The web's pre-order look at the menu: the whole outlet catalogue, fresh,
   * reduced to what the check needs. Off-menu products are kept (marked
   * unavailable) so a line whose product was taken off sale is reported.
   */
  'checkout/menu-check': async (request, context) => {
    const { encodeProductId, stripIdSuffix, toMoney } = await import('./mappers/common');
    const { merchantId } = request.body as MenuCheckRequest;
    const { businessTypeID, outletID } = decodeMerchantId(merchantId);
    const store = (await fetchFullCatalogue(merchantId, context))?.[0];

    if (!store) {
      throw new RemoteError(404, 'This place is no longer available.');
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
    const { suffixId } = await import('./mappers/common');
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
  'orders/history': async (_request, context) => {
    if (!context.token) {
      throw new RemoteError(401, 'Sign in to see your orders.');
    }
    const envelope = await remoteRequest<unknown>({
      endpoint: REMOTE.sales.logs,
      body: { OutletID: SALES_LOGS_OUTLET },
      token: context.token,
    });
    return ordersFromEnvelope(envelope);
  },

  /*
   * Delivery orders, as the web places them. With env.liveOrders off (dev)
   * each call is answered here instead: the bodies are still built, so a
   * payload error shows, but no order reaches a restaurant.
   */
  'orders/sale': async (request, context) => {
    const { suffixId } = await import('./mappers/common');
    const { siteHash, outletId, lines, discounts } = request.body as PlaceSaleRequest;
    const outletEnc = suffixId(outletId);
    // One encoded outlet id for the sale and every call after it, as the web.
    const sale = { ...buildSalePayload(lines, outletId, undefined, discounts), E_OutletID: outletEnc };
    const total = sale.AmountToPay;
    // The order in progress keeps the store order's figures, as the web does.
    const figures = {
      subtotal: Number(sale.Products.reduce((sum, line) => sum + Number(line.UnitPrice || 0), 0).toFixed(2)),
      tax: Number(sale.TotalTax) || 0,
      discount: Number(sale.TotalDiscount) || 0,
    };

    if (!env.liveOrders) {
      const orderId = 900000 + (Date.now() % 100000);
      helperBody({ result: `${orderId}&&_dev` }, outletEnc);
      return { salesOrderID: `${orderId}&&_dev`, orderId, receiptCode: 'DEV', outletEnc, total, ...figures } satisfies PlacedSale;
    }

    const query = `?sitehash=${encodeURIComponent(siteHash)}`;
    const placed = parseSellBody(
      await remoteRequest<unknown>({ endpoint: REMOTE.sales.create, suffix: query, body: sale, token: context.token }),
    ) as { data?: Record<string, unknown> } | null;
    assertSellOk(placed, 'Your order could not be placed.');
    const saleData = (placed?.data ?? placed ?? {}) as Record<string, unknown>;

    const confirmed = parseSellBody(
      await remoteRequest<unknown>({
        endpoint: REMOTE.sales.confirm,
        suffix: query,
        body: helperBody(saleData, outletEnc),
        token: context.token,
      }),
    );
    assertSellOk(confirmed, 'Your order could not be placed.');
    const salesOrderID = helperSalesOrderId(confirmed);

    return {
      salesOrderID,
      orderId: idNumber(salesOrderID),
      receiptCode: String(saleData.receiptCode ?? ''),
      outletEnc,
      total,
      ...figures,
    } satisfies PlacedSale;
  },

  'orders/delivery': async (request, context) => {
    const { salesOrderID, outletEnc, siteHash, address } = request.body as SaveDeliveryRequest;
    const body = saveDeliveryBody(salesOrderID, outletEnc, siteHash, address);
    if (!env.liveOrders) {
      return { saved: true };
    }
    try {
      const envelope = await remoteRequest<unknown>({ endpoint: REMOTE.delivery.save, body, token: context.token });
      if (envelope.msgCode !== 'GENERAL_SUCCESS') {
        throw new RemoteError(400, envelope.msgDescription || 'Delivery details could not be saved.');
      }
      return { saved: true };
    } catch (error) {
      return { saved: false, message: (error as Error)?.message || 'Delivery details could not be saved.' };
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
      assertSellOk(parseSellBody(answer), 'The payment could not be recorded.');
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
      assertSellOk(parseSellBody(answer), 'The order status could not be updated.');
    }
    return { ok: true };
  },

  'dine-in/self-checkout': async (request, context) => {
    const { table, lines, discounts } = request.body as SendTableOrderRequest;
    if (!env.liveOrders) {
      // Built as it would be sent, so a payload error still shows in dev.
      buildSalePayload(lines, table.outletId);
      return { reference: 'DEV-TABLE' } satisfies TableOrderResult;
    }
    const envelope = await remoteRequest<unknown>({
      endpoint: REMOTE.dineIn.selfCheckout,
      suffix: tableQuery(table),
      body: buildSalePayload(lines, table.outletId, undefined, discounts),
      token: context.token,
    });
    const data = assertTableOrderAccepted(envelope);
    const reference = data.receiptCode ?? data.salesOrderId ?? data.salesOrderID ?? '';
    return { reference: String(reference) } satisfies TableOrderResult;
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
      throw new RemoteError(401, 'Signed in, but no session was returned. Please try again.');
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
    const customerId = unwrap(envelope, 'Could not create your account. Please try again.');

    // A validation refusal ALSO arrives as GENERAL_SUCCESS: `data` is then a
    // list of field errors and `msgDescription` holds the readable reason,
    // e.g. "Minimum length should be 8 characters in password". Only an id
    // means the account exists.
    if (Array.isArray(customerId) || !/^\d+$/.test(String(customerId).trim())) {
      throw new RemoteError(
        400,
        envelope.msgDescription?.trim() || 'Could not create your account. Please check your details.',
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

  'reservations/availability': async (request, context) => {
    const merchantId = param(request, 'merchantId') as MerchantId;
    const date = param(request, 'date') ?? '';
    const { siteHash, outletID, merchantName } = await fetchSiteHash(merchantId, context);

    const envelope = await remoteRequest<ReservationAvailabilityDto>({
      endpoint: REMOTE.reservations.availability,
      body: { siteHash, outletID, date, time: '', guests: 2 },
      token: context.token,
    });

    return mapAvailability(
      unwrap(envelope, 'Could not check availability. Please try again.'),
      merchantId,
      merchantName,
    ) satisfies ReservationAvailability;
  },

  'reservations/create': async (request, context) => {
    const body = request.body as CreateReservationRequest;
    const { siteHash, outletID, merchantName } = await fetchSiteHash(body.merchantId, context);

    // The backend books in two steps: hold the table, then confirm it with
    // the guest's details. The app models one action, so both happen here.
    const held = await remoteRequest<HoldReservationDto>({
      endpoint: REMOTE.reservations.hold,
      body: {
        siteHash,
        outletID,
        date: body.date,
        time: body.time,
        guests: body.guests,
        seatingOption: seatingNameFor(body.seating),
        replaceReservationCode: '',
      },
      token: context.token,
    });

    const reservationCode = unwrap(held, 'That table was just taken. Try another time.')
      .reservationCode;

    if (!reservationCode) {
      throw new RemoteError(409, 'That table was just taken. Try another time.');
    }

    const confirmed = await remoteRequest<ConfirmReservationDto>({
      endpoint: REMOTE.reservations.confirm,
      body: {
        siteHash,
        reservationCode,
        guestName: body.fullName,
        guestPhone: body.phone,
        occasion: body.occasion ?? '',
        specialRequest: body.specialRequest ?? '',
        optInRestaurant: false,
        optInPlatform: false,
        optInSms: body.wantsTextUpdates,
      },
      token: context.token,
    });

    const result = unwrap(confirmed, 'Could not confirm your booking. Please try again.');

    return {
      reference: result.reservationNumber ?? result.reservationCode ?? reservationCode,
      merchantName,
      merchantImageUrl: '',
      date: body.date,
      time: body.time,
      guests: body.guests,
      seating: body.seating,
    } satisfies Reservation;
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
