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
