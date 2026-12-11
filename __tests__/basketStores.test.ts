import {
  basketReducer,
  basketStores,
  lineAdded,
  linesRestored,
  migrateBasket,
  storeLinesRemoved,
  storeSiteHashResolved,
  type BasketLine,
  type BasketState,
} from '../src/features/basket/basketSlice';
import { isTableBasket } from '../src/features/dineIn/tableCheckout';
import type { TableSession } from '../src/features/dineIn/dineInSlice';
import type { MerchantId, ProductId } from '../src/types';

const A = '4.351.1' as MerchantId;
const B = '4.348.7' as MerchantId;

const line = (merchant: MerchantId, id: string, quantity = 1): BasketLine => ({
  productId: `${merchant}|${id}` as ProductId,
  name: `Item ${id}`,
  imageUrl: '',
  unitPrice: 500,
  quantity,
});

const add = (state: BasketState | undefined, merchant: MerchantId, id: string, quantity = 1) =>
  basketReducer(
    state,
    lineAdded({
      merchantId: merchant,
      merchantName: merchant === A ? 'Store A' : 'Store B',
      merchantImageUrl: '',
      siteHash: merchant === A ? 'hashA' : 'hash+B',
      line: line(merchant, id, quantity),
    }),
  );

describe('a basket with several stores', () => {
  it('adding from a second store keeps the first store’s lines', () => {
    const state = add(add(undefined, A, '1'), B, '2');
    expect(state.lines).toHaveLength(2);
    expect(basketStores(state.lines).map(store => store.merchantId)).toEqual([A, B]);
    expect(basketStores(state.lines)[1]).toMatchObject({ merchantName: 'Store B', siteHash: 'hash+B', outletId: 7 });
  });

  it('the same product in two stores stays two lines', () => {
    const state = add(add(undefined, A, '1'), B, '1');
    expect(state.lines).toHaveLength(2);
  });

  it('the same product in the same store adds up', () => {
    const state = add(add(undefined, A, '1'), A, '1', 2);
    expect(state.lines).toHaveLength(1);
    expect(state.lines[0].quantity).toBe(3);
  });

  it('storeLinesRemoved removes only that store', () => {
    const state = basketReducer(add(add(undefined, A, '1'), B, '2'), storeLinesRemoved({ merchantId: A }));
    expect(state.lines.map(l => l.merchantId)).toEqual([B]);
    expect(state.merchantId).toBe(B);
    expect(state.merchantName).toBe('Store B');
  });

  it('removing the last store empties the basket', () => {
    const state = basketReducer(add(undefined, A, '1'), storeLinesRemoved({ merchantId: A }));
    expect(state.lines).toHaveLength(0);
    expect(state.merchantId).toBeNull();
  });

  it('linesRestored merges with what is there', () => {
    const start = add(undefined, A, '1');
    const restored = [
      { ...line(A, '1', 2), merchantId: A, merchantName: 'Store A' },
      { ...line(B, '9', 1), merchantId: B, merchantName: 'Store B' },
    ];
    const state = basketReducer(start, linesRestored({ lines: restored }));
    expect(state.lines.map(l => [l.productId, l.quantity])).toEqual([
      [`${A}|1`, 3],
      [`${B}|9`, 1],
    ]);
  });

  it('storeSiteHashResolved fills in a store’s siteHash', () => {
    const start = basketReducer(add(undefined, A, '1'), storeSiteHashResolved({ merchantId: A, siteHash: 'new' }));
    expect(start.lines[0].siteHash).toBe('new');
  });

  it('migrateBasket stamps legacy lines with the basket’s store', () => {
    const legacy = {
      merchantId: A,
      merchantName: 'Old store',
      merchantImageUrl: '',
      lines: [line(A, '1')],
      deliveryFee: 0,
      scheduledFor: null,
    } as BasketState;
    const migrated = migrateBasket(legacy);
    expect(migrated.lines[0]).toMatchObject({ merchantId: A, merchantName: 'Old store' });
  });

  it('isTableBasket is false for a mixed basket', () => {
    const table = { merchantId: A } as TableSession;
    const state = add(add(undefined, A, '1'), B, '2');
    expect(isTableBasket(table, basketStores(state.lines))).toBe(false);
    expect(isTableBasket(table, basketStores(add(undefined, A, '1').lines))).toBe(true);
  });
});
