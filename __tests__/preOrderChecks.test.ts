import { runPreOrderChecks, PRE_ORDER_TEXT } from '../src/features/checkout/preOrderChecks';
import type { MenuSnapshot } from '../src/features/checkout/menuCheck';
import type { BasketLine, BasketStore } from '../src/features/basket/basketSlice';
import type { MerchantId, ProductId } from '../src/types';

const line: BasketLine = { productId: 'm|1' as ProductId, name: 'Kebab', imageUrl: '', unitPrice: 800, quantity: 1 };
const menu = (overrides: Partial<MenuSnapshot['products'][number]> = {}, timings: MenuSnapshot['timings'] = null) =>
  async (): Promise<MenuSnapshot> => ({
    products: [{ id: 'm|1' as ProductId, price: 800, unavailable: false, ...overrides }],
    timings,
  });

const store = (merchantId: string, lines: BasketLine[]): BasketStore => ({
  merchantId: merchantId as MerchantId,
  merchantName: merchantId,
  siteHash: 'hash',
  outletId: 1,
  lines,
});

const base = () => ({
  stores: [store('m', [line])],
  isTable: false,
  now: new Date(2026, 11, 7, 10),
  menuCheck: jest.fn(menu()),
  validate: jest.fn(async () => undefined),
  onPricesChanged: jest.fn(),
});

describe('runPreOrderChecks', () => {
  it('checks the menu, then validates, and passes', async () => {
    const deps = base();
    await expect(runPreOrderChecks(deps)).resolves.toEqual({ ok: true });
    expect(deps.validate).toHaveBeenCalledWith({ lines: [line], discounts: {} });
  });

  it("validates the basket's discounts, the ones the order will carry", async () => {
    const discounts = { k: { id: '1&&_a', name: 'Sep Offer', amount: 100, percentage: 50, names: ['Sep Offer'] } };
    const deps = { ...base(), discounts };
    await runPreOrderChecks(deps);
    expect(deps.validate).toHaveBeenCalledWith(expect.objectContaining({ discounts }));
  });

  it('stops on a changed price, updating the basket, without validating', async () => {
    const deps = { ...base(), menuCheck: menu({ price: 900 }) };
    await expect(runPreOrderChecks(deps)).resolves.toEqual({ ok: false, message: PRE_ORDER_TEXT.pricesChanged });
    expect(deps.onPricesChanged).toHaveBeenCalledWith({ 'm|1': 900 });
    expect(deps.validate).not.toHaveBeenCalled();
  });

  it('names unavailable items before anything else', async () => {
    const deps = { ...base(), menuCheck: menu({ unavailable: true }) };
    await expect(runPreOrderChecks(deps)).resolves.toEqual({ ok: false, message: PRE_ORDER_TEXT.unavailable });
  });

  it('stops when the store is closed', async () => {
    const shut = [{ day: 1, intervalMinutes: 30, ranges: [{ open: '12:00', close: '14:00' }] }];
    const deps = { ...base(), menuCheck: menu({}, shut) };
    await expect(runPreOrderChecks(deps)).resolves.toEqual({
      ok: false,
      message: PRE_ORDER_TEXT.closedStore('m', '12:00', true),
    });
    expect(PRE_ORDER_TEXT.closedStore('Kebab House', '12:00', true)).toBe(
      'Kebab House is closed now. It opens at 12:00.',
    );
    expect(PRE_ORDER_TEXT.closedStore('Kebab House', '12:00', false)).toBe(
      'Kebab House is closed now. It opens at 12:00 on its next opening day.',
    );
  });

  it("shows the validation's own message when it refuses", async () => {
    const deps = { ...base(), validate: jest.fn(async () => Promise.reject(new Error('Promo ended.'))) };
    await expect(runPreOrderChecks(deps)).resolves.toEqual({ ok: false, message: 'Promo ended.' });
  });

  it("checks every store's menu, and stops at the first that fails", async () => {
    const other: BasketLine = { productId: 'n|2' as ProductId, name: 'Pizza', imageUrl: '', unitPrice: 900, quantity: 1 };
    const menuCheck = jest.fn(async ({ merchantId }: { merchantId: MerchantId }): Promise<MenuSnapshot> =>
      merchantId === 'm'
        ? { products: [{ id: 'm|1' as ProductId, price: 800, unavailable: false }], timings: null }
        : { products: [{ id: 'n|2' as ProductId, price: 900, unavailable: true }], timings: null },
    );
    const deps = { ...base(), stores: [store('m', [line]), store('n', [other])], menuCheck };
    await expect(runPreOrderChecks(deps)).resolves.toEqual({ ok: false, message: PRE_ORDER_TEXT.unavailable });
    expect(menuCheck.mock.calls.map(([request]) => request.merchantId)).toEqual(['m', 'n']);
    expect(deps.validate).not.toHaveBeenCalled();
  });

  it('validates every store’s lines in one call', async () => {
    const other: BasketLine = { productId: 'n|2' as ProductId, name: 'Pizza', imageUrl: '', unitPrice: 900, quantity: 1 };
    const menuCheck = jest.fn(async ({ merchantId }: { merchantId: MerchantId }): Promise<MenuSnapshot> => ({
      products: [
        merchantId === 'm'
          ? { id: 'm|1' as ProductId, price: 800, unavailable: false }
          : { id: 'n|2' as ProductId, price: 900, unavailable: false },
      ],
      timings: null,
    }));
    const deps = { ...base(), stores: [store('m', [line]), store('n', [other])], menuCheck };
    await expect(runPreOrderChecks(deps)).resolves.toEqual({ ok: true });
    expect(deps.validate).toHaveBeenCalledTimes(1);
    expect(deps.validate).toHaveBeenCalledWith({ lines: [line, other], discounts: {} });
  });

  it('reports a failed menu read', async () => {
    const deps = { ...base(), menuCheck: async () => Promise.reject({ message: 'Offline' }) };
    await expect(runPreOrderChecks(deps)).resolves.toEqual({ ok: false, message: 'Offline' });
  });
});
