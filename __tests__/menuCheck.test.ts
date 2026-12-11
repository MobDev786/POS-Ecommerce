import { isOpenNow, timingsForOutlet, type OutletTiming } from '../src/features/checkout/openingHours';
import { menuVerdict, productUnavailable, type MenuSnapshot } from '../src/features/checkout/menuCheck';
import { basketReducer, linePricesUpdated } from '../src/features/basket/basketSlice';
import type { BasketLine } from '../src/features/basket/basketSlice';
import type { ProductId } from '../src/types';

// 2026-12-07 is a Monday.
const at = (day: number, hour: number, minute = 0) => new Date(2026, 11, 7 + day, hour, minute);
const MONDAY = 0;
const TUESDAY = 1;

describe('isOpenNow', () => {
  const allWeek: OutletTiming[] = [1, 2, 3, 4, 5, 6, 7].map(day => ({
    day,
    intervalMinutes: 30,
    ranges: [{ open: '01:00', close: '23:55' }],
  }));

  it('is open inside a range', () => {
    expect(isOpenNow(allWeek, at(MONDAY, 10))).toBe(true);
  });

  it('is closed after the range closes', () => {
    expect(isOpenNow(allWeek, at(MONDAY, 23, 58))).toBe(false);
  });

  it("runs an overnight range into the next day", () => {
    const overnight: OutletTiming[] = [{ day: 1, intervalMinutes: 30, ranges: [{ open: '22:00', close: '02:00' }] }];
    expect(isOpenNow(overnight, at(TUESDAY, 1))).toBe(true);
    expect(isOpenNow(overnight, at(TUESDAY, 3))).toBe(false);
  });

  it("wraps Sunday night into Monday morning", () => {
    const sunday: OutletTiming[] = [{ day: 7, intervalMinutes: 30, ranges: [{ open: '22:00', close: '02:00' }] }];
    expect(isOpenNow(sunday, at(MONDAY, 1))).toBe(true);
  });

  it('is open when the store gives no timings', () => {
    expect(isOpenNow(null, at(MONDAY, 3))).toBe(true);
    expect(isOpenNow([], at(MONDAY, 3))).toBe(true);
  });
});

describe('timingsForOutlet', () => {
  const week = [{ day: 1, intervalMinutes: 30, ranges: [] }];

  it("picks the outlet's own timings, ignoring id suffixes", () => {
    expect(
      timingsForOutlet([{ storeOutletID: '9&&_x', timings: [] }, { storeOutletID: '12&&_y', timings: week }], 12),
    ).toBe(week);
  });

  it("falls back to a store's only entry", () => {
    expect(timingsForOutlet([{ storeOutletID: 3, timings: week }], 12)).toBe(week);
  });
});

describe('productUnavailable', () => {
  it('is unavailable when not on sale', () => {
    expect(productUnavailable({ isActiveOnSale: false, totalInventoryCount: 5 }, 7)).toBe(true);
  });

  it('is unavailable out of stock, except for restaurants and cafés (types 4 and 20)', () => {
    expect(productUnavailable({ isActiveOnSale: true, totalInventoryCount: 0 }, 7)).toBe(true);
    expect(productUnavailable({ isActiveOnSale: true, totalInventoryCount: 0 }, 4)).toBe(false);
    expect(productUnavailable({ isActiveOnSale: true, totalInventoryCount: '0' }, 20)).toBe(false);
  });
});

describe('menuVerdict', () => {
  const id = (n: number) => `m|${n}` as ProductId;
  const line = (overrides: Partial<BasketLine> = {}): BasketLine => ({
    productId: id(1),
    name: 'Kebab',
    imageUrl: '',
    unitPrice: 800,
    quantity: 1,
    ...overrides,
  });
  const menu = (overrides: Partial<MenuSnapshot> = {}): MenuSnapshot => ({
    products: [
      { id: id(1), price: 800, unavailable: false },
      { id: id(2), price: 300, unavailable: true },
    ],
    timings: null,
    ...overrides,
  });
  const open = { isTable: false, now: at(MONDAY, 10) };

  it('passes an unchanged basket', () => {
    expect(menuVerdict([line()], menu(), open)).toEqual({ ok: true });
  });

  it('reports a product the menu no longer has', () => {
    const verdict = menuVerdict([line({ productId: id(9), name: 'Gone' })], menu(), open);
    expect(verdict).toMatchObject({ ok: false, unavailable: ['Gone'] });
  });

  it('reports a product that is off sale', () => {
    const verdict = menuVerdict([line({ productId: id(2), name: 'Off', unitPrice: 300 })], menu(), open);
    expect(verdict).toMatchObject({ ok: false, unavailable: ['Off'] });
  });

  it('reports a changed price', () => {
    const verdict = menuVerdict([line({ unitPrice: 750 })], menu(), open);
    expect(verdict).toEqual({
      ok: false,
      unavailable: [],
      priceChanges: [{ productId: id(1), name: 'Kebab', from: 750, to: 800 }],
      closed: false,
    });
  });

  it("compares a recipe line's own price", () => {
    const recipe = { key: 'k', correlationId: 5, removedIngredientIds: [], removedIngredientNames: [], extras: [] };
    const verdict = menuVerdict([line({ unitPrice: 700, recipe, optionsSummary: '- Onion' })], menu(), open);
    expect(verdict).toMatchObject({ ok: false, priceChanges: [{ from: 700, to: 800 }] });
  });

  it("checks a recipe extra's availability, not its price", () => {
    const extra = { parentKey: 'k', correlationId: 5, recipeExtraItemId: 'x' };
    expect(menuVerdict([line({ unitPrice: 50, recipeExtra: extra })], menu(), open)).toEqual({ ok: true });
    expect(
      menuVerdict([line({ productId: id(2), name: 'Cheese', recipeExtra: extra })], menu(), open),
    ).toMatchObject({ ok: false, unavailable: ['Cheese'] });
  });

  it('stops when the store is closed', () => {
    const shut = menu({ timings: [{ day: 1, intervalMinutes: 30, ranges: [{ open: '12:00', close: '14:00' }] }] });
    expect(menuVerdict([line()], shut, open)).toMatchObject({
      ok: false,
      closed: true,
      opensAt: '12:00',
      opensToday: true,
    });
  });

  it('ignores opening hours for a table order', () => {
    const shut = menu({ timings: [{ day: 1, intervalMinutes: 30, ranges: [{ open: '12:00', close: '14:00' }] }] });
    expect(menuVerdict([line()], shut, { ...open, isTable: true })).toEqual({ ok: true });
  });
});

describe('linePricesUpdated', () => {
  it("moves plain and recipe lines to the menu's price, leaving extras", () => {
    const start = {
      merchantId: 'm' as never,
      merchantName: 'M',
      merchantImageUrl: '',
      deliveryFee: 0,
      scheduledFor: null,
      lines: [
        { productId: 'm|1' as ProductId, name: 'A', imageUrl: '', unitPrice: 750, quantity: 2 },
        {
          productId: 'm|1' as ProductId,
          name: 'Cheese',
          imageUrl: '',
          unitPrice: 50,
          quantity: 1,
          recipeExtra: { parentKey: 'k', correlationId: 1, recipeExtraItemId: 'x' },
        },
      ],
    };
    const next = basketReducer(start, linePricesUpdated({ prices: { ['m|1' as ProductId]: 800 } }));
    expect(next.lines.map(l => l.unitPrice)).toEqual([800, 50]);
  });
});
