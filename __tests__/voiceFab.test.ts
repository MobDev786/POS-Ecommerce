import { fabBottom, voiceOrderContext } from '../src/features/voiceOrder/voiceFab';
import type { MerchantId } from '../src/types';

const merchantId = 'm1' as MerchantId;

describe('fabBottom', () => {
  it('sits at the base when nothing floats below it', () => {
    expect(fabBottom({ base: 28, basketBar: false, ordersPill: false })).toBe(28);
  });

  it('rises above the basket bar', () => {
    expect(fabBottom({ base: 28, basketBar: true, ordersPill: false })).toBe(28 + 58 + 12);
  });

  it('rises above the orders pill too', () => {
    expect(fabBottom({ base: 28, basketBar: true, ordersPill: true })).toBe(28 + 58 + 12 + 44);
    expect(fabBottom({ base: 28, basketBar: false, ordersPill: true })).toBe(28 + 44 + 12);
  });
});

describe('voiceOrderContext', () => {
  it('is a table order when seated at this restaurant', () => {
    expect(
      voiceOrderContext({ merchantId, restaurantName: 'Antalya', table: { merchantId, tableId: 12 }, tableLabel: 'Table 12' }),
    ).toEqual({ type: 'dineIn', restaurantId: merchantId, restaurantName: 'Antalya', tableId: 12, tableLabel: 'Table 12' });
  });

  it('is delivery elsewhere', () => {
    expect(
      voiceOrderContext({
        merchantId,
        restaurantName: 'Antalya',
        table: { merchantId: 'other' as MerchantId, tableId: 3 },
        tableLabel: 'Table 3',
      }),
    ).toEqual({ type: 'delivery', restaurantId: merchantId, restaurantName: 'Antalya' });
    expect(voiceOrderContext({ merchantId, restaurantName: 'Antalya', table: null, tableLabel: '' }).type).toBe('delivery');
  });
});
