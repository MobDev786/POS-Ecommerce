import { resolveMockHandler } from '../src/services/mock/handlers';
import { resolveGatewayHandler } from '../src/services/remote/gateway';

const recipeUrl = 'products/4.351.1|31/recipe';

describe('templated routes', () => {
  it('routes products/:id/recipe with the id as a param, in both transports', () => {
    for (const resolve of [resolveMockHandler, resolveGatewayHandler]) {
      const found = resolve({ url: recipeUrl, method: 'GET' } as never);
      expect(found).toBeDefined();
      expect(found!.request.params).toMatchObject({ id: '4.351.1|31' });
    }
  });

  it('answers the mock recipe with null: the mock menu has no recipes', () => {
    const found = resolveMockHandler({ url: recipeUrl, method: 'GET' } as never)!;
    expect(found.handler(found.request)).toEqual({ data: null });
  });

  it('keeps products/:id routing to the product', () => {
    const found = resolveGatewayHandler({ url: 'products/4.351.1|31', method: 'GET' } as never);
    expect(found!.request.params).toMatchObject({ id: '4.351.1|31' });
  });
});

describe('orders/history', () => {
  it('is answered by both transports', () => {
    for (const resolve of [resolveMockHandler, resolveGatewayHandler]) {
      expect(resolve({ url: 'orders/history', method: 'GET' } as never)).toBeDefined();
    }
  });

  it('serves the sample orders from the mock, newest first', () => {
    const found = resolveMockHandler({ url: 'orders/history', method: 'GET' } as never)!;
    const { data } = found.handler(found.request) as { data: { orders: { statusId: number }[]; hasMore: boolean } };
    expect(data.orders.map(order => order.statusId)).toEqual([12, 3, 6, 11]);
    expect(data.hasMore).toBe(false);
  });

  it('asks for a sign-in instead of calling the backend without one', async () => {
    const found = resolveGatewayHandler({ url: 'orders/history', method: 'GET' } as never)!;
    await expect(found.handler(found.request, { token: null })).rejects.toMatchObject({ status: 401 });
  });
});

describe('promotions/list', () => {
  it('is answered by both transports', () => {
    for (const resolve of [resolveMockHandler, resolveGatewayHandler]) {
      expect(resolve({ url: 'promotions/list', method: 'POST' } as never)).toBeDefined();
    }
  });
});

describe('home/dish-categories', () => {
  afterEach(() => jest.restoreAllMocks());

  it('is answered by both transports', () => {
    for (const resolve of [resolveMockHandler, resolveGatewayHandler]) {
      expect(resolve({ url: 'home/dish-categories', method: 'GET' } as never)).toBeDefined();
    }
  });

  it('posts to Storefront/GetDishCategories with no body, as the web does, and maps the answer', async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      text: async () =>
        JSON.stringify({
          data: [{ name: 'PIZZA', storeCount: 1, productCount: 8, photo: 'https://img/pizza.jpg' }],
          msgCode: 'GENERAL_SUCCESS',
        }),
    } as Response);
    const found = resolveGatewayHandler({ url: 'home/dish-categories', method: 'GET' } as never)!;

    await expect(found.handler(found.request, { token: null })).resolves.toEqual([
      { name: 'PIZZA', storeCount: 1, productCount: 8, imageUrl: 'https://img/pizza.jpg' },
    ]);
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toMatch(/\/Storefront\/GetDishCategories$/);
    expect(init).toMatchObject({ method: 'POST', body: undefined });
  });
});

describe('the product catalog (SearchProducts, GetOutletsByTag)', () => {
  const answer = (body: unknown, status = 200) =>
    ({ ok: status < 400, status, text: async () => (typeof body === 'string' ? body : JSON.stringify(body)) }) as Response;
  const ask = (url: string, params: Record<string, string>) => {
    const found = resolveGatewayHandler({ url, method: 'GET', params } as never)!;
    return found.handler(found.request, { token: null });
  };

  beforeEach(() => jest.spyOn(console, 'warn').mockImplementation(() => undefined));
  afterEach(() => jest.restoreAllMocks());

  it('is answered by both transports', () => {
    for (const resolve of [resolveMockHandler, resolveGatewayHandler]) {
      expect(resolve({ url: 'catalog/search', method: 'GET' } as never)).toBeDefined();
      expect(resolve({ url: 'catalog/tag', method: 'GET' } as never)).toBeDefined();
    }
  });

  it('asks SearchProducts for the term, lowercased and trimmed, in the listing\'s types', async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValue(
      answer({ msgCode: 'GENERAL_SUCCESS', data: { available: true, outlets: [{ storeRequestID: 101, storeOutletID: 3 }] } }),
    );
    await expect(ask('catalog/search', { search: '  Burger ', types: '4,20' })).resolves.toEqual({
      available: true,
      outlets: [{ storeRequestID: 101, storeOutletID: 3 }],
    });
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toMatch(/\/Storefront\/SearchProducts$/);
    expect(init).toMatchObject({ method: 'POST' });
    expect(JSON.parse(String(init?.body))).toEqual({ search: 'burger', businessTypeIDs: [4, 20] });
  });

  it('asks the same question once in a minute, even while it is on its way', async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValue(
      answer({ msgCode: 'GENERAL_SUCCESS', data: { available: true, outlets: [] } }),
    );
    await Promise.all([ask('catalog/search', { search: 'pizza', types: '4,20' }), ask('catalog/search', { search: 'Pizza', types: '4,20' })]);
    await ask('catalog/search', { search: 'pizza', types: '4,20' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('asks GetOutletsByTag for the tag', async () => {
    const fetchMock = jest.spyOn(globalThis, 'fetch').mockResolvedValue(
      answer({ msgCode: 'GENERAL_SUCCESS', data: { Available: true, Outlets: [{ StoreRequestID: 7, StoreOutletID: 1 }] } }),
    );
    await expect(ask('catalog/tag', { tag: 'Seafood', types: '4,20' })).resolves.toEqual({
      available: true,
      outlets: [{ storeRequestID: 7, storeOutletID: 1 }],
    });
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toMatch(/\/Storefront\/GetOutletsByTag$/);
    expect(JSON.parse(String(init?.body))).toEqual({ tag: 'Seafood', businessTypeIDs: [4, 20] });
  });

  it('reads a failed call, or a failure code, as a catalog that is not available', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(answer('', 404));
    await expect(ask('catalog/search', { search: 'kebab', types: '4,20' })).resolves.toEqual({ available: false, outlets: [] });
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(answer({ msgCode: 'GENERAL_ERROR', msgDescription: 'x' }));
    await expect(ask('catalog/tag', { tag: 'Vegan', types: '4,20' })).resolves.toEqual({ available: false, outlets: [] });
    expect(console.warn).toHaveBeenCalled();
  });
});

describe('search, narrowed by the product catalog', () => {
  const outlet = (storeOutletID: number, outletName: string) => ({ storeOutletID, outletName, isActive: true });
  const stores = [
    { storeRequestID: 101, storeName: 'Grill House', businessTypeID: 20, siteHash: 'a', outlets: [outlet(3, 'Luqa'), outlet(4, 'Qormi')] },
    { storeRequestID: 205, storeName: 'Corner Shop', businessTypeID: 13, siteHash: 'b', outlets: [outlet(9, 'Mosta')] },
  ];
  const menu = (name: string) => ({
    msgCode: 'GENERAL_SUCCESS',
    data: { stores: [{ storeRequestID: 101, storeName: 'Grill House', productsByCategory: [{ categoryID: 1, categoryName: 'Mains', products: [{ productID: '1', productName: name, retailPrice: 5, isActiveOnSale: true }] }] }] },
  });

  afterEach(() => jest.restoreAllMocks());

  it('loads only the menus of the outlets the catalog names', async () => {
    const asked: string[] = [];
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
      const path = String(url);
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      asked.push(path.replace(/.*\/Storefront\//, '') + (body?.outletID ? `:${body.outletID}` : ''));
      const json = path.endsWith('GetBusinessTypes')
        ? { msgCode: 'GENERAL_SUCCESS', data: [{ id: 20, label: 'Restaurant' }, { id: 13, label: 'Groceries' }] }
        : path.endsWith('GetAllStoresWithOutlets')
          ? { msgCode: 'GENERAL_SUCCESS', data: stores }
          : path.endsWith('SearchProducts')
            ? { msgCode: 'GENERAL_SUCCESS', data: { available: true, outlets: [{ storeRequestID: 101, storeOutletID: 3 }] } }
            : menu('Mixed Grill');
      return { ok: true, status: 200, text: async () => JSON.stringify(json) } as Response;
    });
    const found = resolveGatewayHandler({ url: 'search', method: 'GET', params: { q: 'grill plate' } } as never)!;
    await found.handler(found.request, { token: null });

    const menus = asked.filter(call => call.startsWith('GetAllStoresWithProducts'));
    // Only outlet 3 is named; no venue's name has "grill plate", so none passes by its name.
    expect(menus.map(call => call.split(':')[1]).sort()).toEqual(['3']);
    const search = asked.find(call => call.startsWith('SearchProducts'));
    expect(search).toBeDefined();
    // Waits for the catalog before any menu.
    expect(asked.indexOf(search!)).toBeLessThan(asked.indexOf(menus[0]));
  });
});

describe('venue-items, whole menu for a tag', () => {
  const page = (ids: number[], hasMoreProducts: boolean) => ({
    msgCode: 'GENERAL_SUCCESS',
    data: {
      stores: [
        {
          storeRequestID: 348,
          storeName: 'Antalya',
          hasMoreProducts,
          productsByCategory: [
            { categoryID: 1, categoryName: 'Mains', products: ids.map(id => ({ productID: String(id), productName: `Item ${id}`, retailPrice: 5, isActiveOnSale: true })) },
          ],
        },
      ],
    },
  });
  const serve = (pages: unknown[]) => {
    const bodies: Record<string, unknown>[] = [];
    jest.spyOn(globalThis, 'fetch').mockImplementation(async (_url, init) => {
      const body = JSON.parse(String(init?.body));
      bodies.push(body);
      const json = pages[Math.min(Number(body.productPageNo) - 1, pages.length - 1)];
      return { ok: true, status: 200, text: async () => JSON.stringify(json) } as Response;
    });
    return bodies;
  };
  const ask = (params: Record<string, string>) => {
    const found = resolveGatewayHandler({ url: 'venue-items', method: 'GET', params } as never)!;
    return found.handler(found.request, { token: null }) as Promise<{ products: { name: string }[] }>;
  };

  afterEach(() => jest.restoreAllMocks());

  it('reads only the first items without a tag', async () => {
    const bodies = serve([page([1, 2], true)]);
    const answer = await ask({ merchantId: '20.348.1', soleOutlet: 'false' });
    expect(answer.products).toHaveLength(2);
    expect(bodies).toHaveLength(1);
    expect(bodies[0]).toMatchObject({ productPageNo: 1, productPageSize: 12 });
  });

  it('reads every page of the menu when asked for all of it', async () => {
    const bodies = serve([page([1, 2], true), page([3, 4], false)]);
    const answer = await ask({ merchantId: '20.348.1', soleOutlet: 'false', full: 'true' });
    expect(answer.products.map(product => product.name)).toEqual(['Item 1', 'Item 2', 'Item 3', 'Item 4']);
    expect(bodies.map(body => body.productPageNo)).toEqual([1, 2]);
  });
});
