import {
  isTableBasket,
  needsBasketSwitchConfirm,
  placeOrderStep,
} from '../src/features/dineIn/tableCheckout';
import type { TableSession } from '../src/features/dineIn/dineInSlice';
import type { MerchantId } from '../src/types';

const here = '4.351.1' as MerchantId;
const elsewhere = '4.12.1' as MerchantId;

const table: TableSession = {
  tableId: 39,
  floorId: 20,
  siteHash: 'D5FaTazsmwM^',
  storeRequestID: 351,
  outletId: 1,
  businessTypeId: 4,
  merchantId: here,
  restaurantName: 'mc',
  coordinates: null,
  startedAt: 1_800_000_000_000,
};

describe('isTableBasket', () => {
  it("is a table order when the basket belongs to the table's restaurant", () => {
    expect(isTableBasket(table, here)).toBe(true);
  });

  it('is a normal order for another restaurant, an empty basket or no table', () => {
    expect(isTableBasket(table, elsewhere)).toBe(false);
    expect(isTableBasket(table, null)).toBe(false);
    expect(isTableBasket(null, here)).toBe(false);
  });
});

describe('placeOrderStep', () => {
  it('asks a guest (no session) to sign in first', () => {
    expect(placeOrderStep({ hasSession: false, isNear: true })).toBe('sign-in');
  });

  it('checks location before anything else when the customer is not confirmed near', () => {
    expect(placeOrderStep({ hasSession: false, isNear: false })).toBe('not-near');
    expect(placeOrderStep({ hasSession: true, isNear: false })).toBe('not-near');
  });

  it('sends the order for a signed-in customer at the venue', () => {
    expect(placeOrderStep({ hasSession: true, isNear: true })).toBe('send');
  });
});

describe('needsBasketSwitchConfirm', () => {
  const basket = { merchantId: here, lineCount: 2 };

  it("asks before another restaurant's item would wipe the table basket", () => {
    expect(needsBasketSwitchConfirm(table, basket, elsewhere)).toBe(true);
  });

  it('adds without asking for the same restaurant, an empty basket or no table', () => {
    expect(needsBasketSwitchConfirm(table, basket, here)).toBe(false);
    expect(needsBasketSwitchConfirm(table, { merchantId: null, lineCount: 0 }, elsewhere)).toBe(
      false,
    );
    expect(needsBasketSwitchConfirm(null, basket, elsewhere)).toBe(false);
  });
});
