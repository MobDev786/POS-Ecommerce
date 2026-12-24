import type {
  ChainDetail,
  MerchantId,
  OrderId,
  HomeFeed,
  Merchant,
  MerchantDetail,
  MerchantKind,
  Order,
} from '../../types';
import type { Session } from '../../features/auth/authSlice';
import type { SignInRequest, SignUpRequest } from '../../features/auth/api/authApi';
import type { ApiError, ApiRequest } from '../api/baseQuery';
import { MOCK_DISH_CATEGORIES, MOCK_HOME_FEED } from './data';
import {
  ALL_LISTED_MERCHANTS,
  ALL_PRODUCTS,
  MOCK_CHAINS,
  MOCK_CHAIN_DETAILS,
  MOCK_MERCHANT_DETAILS,
  optionGroupsForProduct,
} from './menus';
import { MOCK_ORDERS } from './orders';
import { SALES_LOGS_SAMPLE } from './salesLogsSample';
import { mapSalesLogs } from '../remote/mappers/salesLogs';
import type { CustomerOrderPage } from '../../features/orders/customerOrder';
import { searchCatalogue } from '../remote/mappers/search';

/** Same shape RTK Query expects back from a base query. */
export type MockResult = { data: unknown } | { error: ApiError };

export type MockHandler = (request: ApiRequest) => MockResult;

const ok = (data: unknown): MockResult => ({ data });
const fail = (status: number, message: string): MockResult => ({ error: { status, message } });
const notFound = (what: string) => fail(404, `${what} not found`);

/**
 * Orders placed during this session.
 *
 * The mock layer has to remember them: the confirmation and tracking screens
 * fetch the order back by id straight after placing it, exactly as they will
 * against the real backend.
 */
const placedOrders: Order[] = [];

const allOrders = (): readonly Order[] => [...placedOrders, ...MOCK_ORDERS];

const session = (user: Session['user']): Session => ({
  accessToken: `mock-token-${user.id}`,
  user,
});

/**
 * Mirrors the future REST surface: one entry per endpoint path. Handlers get
 * the full request, so a POST can branch on its body the way the real
 * endpoint will — including the failure cases screens have to handle.
 *
 * Paths with an id are matched by the leading segment, so "merchants/m_x"
 * lands on the "merchants/:id" entry.
 */
export const mockHandlers: Record<string, MockHandler> = {
  'home/feed': () => ok(MOCK_HOME_FEED satisfies HomeFeed),
  'home/dish-categories': () => ok(MOCK_DISH_CATEGORIES),
  'home/business-types': () => ok(MOCK_HOME_FEED.categories),
  // The mock has no product catalog: every outlet loads, as when the real one is unavailable.
  'catalog/search': () => ok({ available: false, outlets: [] }),
  'catalog/tag': () => ok({ available: false, outlets: [] }),

  merchants: ({ params }) => {
    const kind = (params as { kind?: MerchantKind } | undefined)?.kind;
    return ok(
      (kind
        ? ALL_LISTED_MERCHANTS.filter(m => m.kind === kind)
        : ALL_LISTED_MERCHANTS) satisfies readonly Merchant[],
    );
  },

  /** Every listed place as a category venue, as the live category page reads them. */
  'category-venues': () =>
    ok(
      ALL_LISTED_MERCHANTS.map(merchant => ({
        merchant,
        storeRequestID: 0,
        storeName: merchant.name,
        outletName: '',
        soleOutlet: true,
      })),
    ),

  'venue-items': ({ params }) => {
    const merchantId = (params as { merchantId?: string } | undefined)?.merchantId;
    return ok({ products: ALL_PRODUCTS.filter(product => product.merchantId === merchantId).slice(0, 12) });
  },

  chains: () => ok(MOCK_CHAINS),

  /** Backs the search screen: one request, both kinds of result. */
  search: ({ params }) => {
    const query = String((params as { q?: string } | undefined)?.q ?? '')
      .trim()
      .toLowerCase();

    if (query.length === 0) {
      return ok({ stores: [] });
    }

    // The same matching and grouping as the live search.
    return ok(
      searchCatalogue(
        ALL_LISTED_MERCHANTS.map(merchant => ({
          merchant,
          products: ALL_PRODUCTS.filter(product => product.merchantId === merchant.id),
        })),
        query,
      ),
    );
  },

  'merchants/:id': ({ params }) => {
    const id = (params as { id: string }).id;
    const detail = MOCK_MERCHANT_DETAILS[id];
    return detail ? ok(detail satisfies MerchantDetail) : notFound('Merchant');
  },

  'chains/:id': ({ params }) => {
    const id = (params as { id: string }).id;
    const detail = MOCK_CHAIN_DETAILS[id];
    return detail ? ok(detail satisfies ChainDetail) : notFound('Brand');
  },

  'products/:id': ({ params }) => {
    const id = (params as { id: string }).id;
    const found = ALL_PRODUCTS.find(p => p.id === id);
    if (!found) {
      return notFound('Product');
    }
    return ok({ product: found, optionGroups: optionGroupsForProduct(found.id) });
  },

  // The mock menu has no recipes: every product orders as it is.
  'products/:id/recipe': () => ok(null),

  orders: () => ok(allOrders()),

  'orders/history': () => {
    const orders = mapSalesLogs(SALES_LOGS_SAMPLE);
    return ok({ orders, page: 1, hasMore: false, totalRecords: orders.length } satisfies CustomerOrderPage);
  },

  'orders/:id': ({ params }) => {
    const id = (params as { id: string }).id;
    const found = allOrders().find(o => o.id === id);
    return found ? ok(found satisfies Order) : notFound('Order');
  },

  'orders/place': ({ body }) => {
    const { merchantId, merchantName, merchantImageUrl, lines } = body as {
      merchantId: MerchantId;
      merchantName: string;
      merchantImageUrl: string;
      lines: readonly { productId: string; name: string; imageUrl: string; unitPrice: number; quantity: number }[];
    };

    const subtotal = lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0);
    const sequence = placedOrders.length + 1;

    const order: Order = {
      ...MOCK_ORDERS[0],
      id: `o_new_${sequence}` as OrderId,
      reference: `ORD-49${String(sequence).padStart(3, '0')}`,
      merchantId,
      merchantName,
      merchantImageUrl,
      status: 'placed',
      etaMinutes: 35,
      placedOn: new Date().toISOString().slice(0, 10),
      lines: lines.map(line => ({
        productId: line.productId as Order['lines'][number]['productId'],
        name: line.name,
        imageUrl: line.imageUrl,
        quantity: line.quantity,
        total: line.unitPrice * line.quantity,
      })),
      timeline: [{ status: 'placed', at: '—' }],
      subtotal,
      deliveryFee: 0,
      vat: Math.round(subtotal * 0.18),
      total: subtotal,
    };

    placedOrders.unshift(order);
    return ok(order);
  },

  // Any table link lands on the first mock restaurant.
  'dine-in/resolve': () => {
    const detail = Object.values(MOCK_MERCHANT_DETAILS).find(d => d.merchant.kind === 'restaurant');
    if (!detail) {
      return notFound('Restaurant');
    }
    return ok({
      merchantId: detail.merchant.id,
      storeRequestID: 1,
      outletId: 1,
      businessTypeId: 20,
      restaurantName: detail.merchant.name,
      coordinates: null,
    });
  },

  'dine-in/waiter-alert': () => ok({ sent: true }),

  'dine-in/self-checkout': () => ok({ reference: '#1042' }),

  // Mock stores run no promotions.
  'promotions/list': () => ok([]),
  'promotions/for-stores': () => ok({}),

  'checkout/validate': () => ok({ valid: true }),

  'orders/transit': ({ body }) => {
    const { lines } = body as { lines: { unitPrice: number; quantity: number }[] };
    const total = Number((lines.reduce((sum, l) => sum + l.unitPrice * l.quantity, 0) / 100).toFixed(2));
    const transitOrderId = 900000 + (Date.now() % 100000);
    return ok({ transitOrderId, outletEnc: '1&&_mock', total, subtotal: total, tax: 0, discount: 0 });
  },
  'orders/delivery': () => ok({ saved: true }),
  'orders/payment': () => ok({ ok: true }),
  'orders/status': () => ok({ ok: true }),

  // The mock menu never changes and has no hours, so the check always passes.
  'checkout/menu-check': ({ body }) => {
    const detail = MOCK_MERCHANT_DETAILS[(body as { merchantId: string }).merchantId];
    if (!detail) {
      return notFound('Merchant');
    }
    const products = [...detail.popular, ...detail.sections.flatMap(section => section.products)];
    return ok({
      products: products.map(product => ({ id: product.id, price: product.price, unavailable: false })),
      timings: null,
    });
  },

  'auth/sign-in': ({ body }) => {
    const { email, password } = body as SignInRequest;

    // One canned rejection so the screen's error path is exercised in dev.
    if (password === 'wrong') {
      return fail(401, 'That email and password do not match.');
    }

    return ok(session({ id: 'u_1', firstName: 'Sara', lastName: 'Borg', email }));
  },

  'auth/sign-up': ({ body }) => {
    const { firstName, lastName, email, phone } = body as SignUpRequest;

    if (email === 'taken@buzztill.com') {
      return fail(409, 'An account with that email already exists.');
    }

    return ok({ session: session({ id: 'u_new', firstName, lastName, email, phone }) });
  },
};

/**
 * Resolves a concrete path to its handler, turning the id segment of a
 * templated route into a param. Keeps endpoint definitions reading like real
 * URLs ("merchants/m_x") instead of carrying ad-hoc lookup keys.
 */
export function resolveMockHandler(
  request: ApiRequest,
): { handler: MockHandler; request: ApiRequest } | undefined {
  const direct = mockHandlers[request.url];
  if (direct) {
    return { handler: direct, request };
  }

  // "<resource>/<id>" or "<resource>/<id>/<sub-resource>".
  const segments = request.url.split('/');
  if (segments.length === 2 || segments.length === 3) {
    const template = [segments[0], ':id', ...segments.slice(2)].join('/');
    const templated = mockHandlers[template];
    if (templated) {
      return {
        handler: templated,
        request: { ...request, params: { ...request.params, id: segments[1] } },
      };
    }
  }

  return undefined;
}
