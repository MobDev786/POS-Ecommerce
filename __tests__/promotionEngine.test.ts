import type { BasketLine } from '../src/features/basket/basketSlice';
import { lineKey } from '../src/features/basket/recipeLines';
import {
  basketPromotions,
  discountTotal,
  extractPromotionList,
} from '../src/features/promotions/promotionEngine';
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
