import type { BasketLine } from '../src/features/basket/basketSlice';
import { lineKey } from '../src/features/basket/recipeLines';
import {
  basketPromotions,
  discountTotal,
  extractPromotionList,
  promotionsStatus,
  promotionsSuffix,
  safeBasketPromotions,
  statusPromotions,
  storesPromotions,
} from '../src/features/promotions/promotionEngine';
import type { BasketStore } from '../src/features/basket/basketSlice';
import { STORE_348_PROMOTIONS } from '../src/services/mock/promotionsSample';
import type { ProductId } from '../src/types';

const OUTLET = 1;
const promos = () => extractPromotionList(STORE_348_PROMOTIONS);

/** Product 51 ("Samsung S26") at €303000, as store 348 sells it. */
const line = (quantity: number): BasketLine => ({
  productId: '20.348.1|51' as ProductId,
  name: 'Samsung S26',
  imageUrl: '',
  unitPrice: 30300000,
  quantity,
});

describe('basketPromotions', () => {
  // The backend's own answers (ValidateEcommercePromotions, 2026-12-04).
  it('gives one unit Sep Offer, 50% off, as the backend expects', () => {
    const one = line(1);
    const map = basketPromotions([one], promos(), OUTLET);
    expect(map[lineKey(one)]).toMatchObject({ name: 'Sep Offer', amount: 15150000, percentage: 50 });
    expect(discountTotal(map)).toBe(15150000);
  });

  it('gives three units Adv Promo instead, 5% off the two rewarded', () => {
    const three = line(3);
    const map = basketPromotions([three], promos(), OUTLET);
    expect(map[lineKey(three)]).toMatchObject({ name: 'Adv Promo', amount: 3030000, percentage: 5 });
  });

  it('gives nothing without promotions', () => {
    expect(basketPromotions([line(1)], [], OUTLET)).toEqual({});
  });

  it('leaves out a promotion for another outlet', () => {
    const elsewhere = promos().map(promo => ({ ...promo, outletIDs: [2] }));
    expect(basketPromotions([line(1)], elsewhere, OUTLET)).toEqual({});
  });
});

describe('extractPromotionList', () => {
  it('reads every shape the web reads, and drops inactive promotions', () => {
    const a = { promotionID: 'a' };
    const b = { promotionID: 'b', isActive: false };
    const c = { promotionID: 'c' };
    const d = { promotionID: 'd' };
    expect(
      extractPromotionList([{ data: [a, b] }, { data: { promotions: [c] } }, { data: { data: [d] } }, { data: null }]),
    ).toEqual([a, c, d]);
    expect(extractPromotionList(undefined)).toEqual([]);
  });
});

describe('promotionsSuffix', () => {
  it('puts the encoded outlet in the path and the siteHash in the query, both escaped', () => {
    expect(promotionsSuffix(1, 'ya4q+K/x', id => `${id}&&_u`)).toBe('/1%26%26_u?siteHash=ya4q%2BK%2Fx');
  });
});

describe('safeBasketPromotions', () => {
  it('prices the basket like basketPromotions', () => {
    expect(safeBasketPromotions([line(1)], promos(), OUTLET)).toEqual(basketPromotions([line(1)], promos(), OUTLET));
  });

  it('gives null instead of throwing on a malformed promotion', () => {
    const broken = promos().map(promo => ({ ...promo, outletIDs: 7 as never }));
    expect(() => basketPromotions([line(1)], broken, OUTLET)).toThrow();
    expect(safeBasketPromotions([line(1)], broken, OUTLET)).toBeNull();
  });
});

describe('promotionsStatus', () => {
  const base = { hasLines: true, hasStore: true, isFetching: false, isError: false, hasData: true };

  it('is ready with promotions loaded, or with nothing to price', () => {
    expect(promotionsStatus(base)).toBe('ready');
    expect(promotionsStatus({ ...base, hasLines: false, hasData: false })).toBe('ready');
  });

  it('is loading until the store is known and its promotions are in', () => {
    expect(promotionsStatus({ ...base, hasStore: false, hasData: false })).toBe('loading');
    expect(promotionsStatus({ ...base, isFetching: true })).toBe('loading');
    expect(promotionsStatus({ ...base, hasData: false })).toBe('loading');
  });

  it('is an error when loading failed, so the order waits for a retry', () => {
    expect(promotionsStatus({ ...base, isError: true })).toBe('error');
  });

  it('is an error, not loading forever, when the store itself failed to load', () => {
    expect(promotionsStatus({ ...base, hasStore: false, hasData: false, storeFailed: true })).toBe('error');
  });

  it('is an error when the engine could not price the basket', () => {
    expect(promotionsStatus({ ...base, engineFailed: true })).toBe('error');
  });
});

describe('statusPromotions', () => {
  it("lists each discounted line's promotion id, as the web does, and the savings in euros", () => {
    const promo = (id: string, amount: number) => ({ id, name: id, amount, percentage: 0, names: [id] });
    expect(statusPromotions({ a: promo('1&&_a', 250), b: promo('1&&_a', 100) })).toEqual({ ids: ['1&&_a', '1&&_a'], savings: 3.5 });
    expect(statusPromotions({})).toEqual({ ids: [], savings: 0 });
  });
});

describe('storesPromotions', () => {
  const store = (merchantId: string, outletId: number, lines: BasketLine[]) =>
    ({ merchantId, merchantName: merchantId, siteHash: 'h', outletId, lines }) as BasketStore;

  it("keeps each store's discount on its own lines", () => {
    const phone = line(1);
    const other: BasketLine = { productId: '4.99.2|51' as ProductId, name: 'Other S26', imageUrl: '', unitPrice: 30300000, quantity: 1 };
    const stores = [store('20.348.1', OUTLET, [phone]), store('4.99.2', 2, [other])];
    const map = storesPromotions(stores, { '20.348.1': promos() });
    expect(map?.[lineKey(phone)]).toMatchObject({ name: 'Sep Offer' });
    expect(map?.[lineKey(other)]).toBeUndefined();
  });

  it('is null when one store cannot be priced', () => {
    const broken = promos().map(promo => ({ ...promo, outletIDs: 7 as never }));
    expect(storesPromotions([store('20.348.1', OUTLET, [line(1)])], { '20.348.1': broken })).toBeNull();
  });
});
