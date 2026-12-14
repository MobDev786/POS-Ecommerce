import {
  tableOrderSteps,
  isTableBasket,
  isTableMenu,
  basketSwitchPrompt,
  placeOrderStep,
  tableOrderDoneState,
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
    expect(isTableBasket(table, [{ merchantId: here }])).toBe(true);
  });

  it('is a normal order for another restaurant, an empty basket or no table', () => {
    expect(isTableBasket(table, [{ merchantId: elsewhere }])).toBe(false);
    expect(isTableBasket(table, [])).toBe(false);
    expect(isTableBasket(null, [{ merchantId: here }])).toBe(false);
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

describe('basketSwitchPrompt', () => {
  const tableBasket = { merchantId: here, lineCount: 2 };
  const otherBasket = { merchantId: elsewhere, lineCount: 1 };

  it("warns that another restaurant's item would drop the table order", () => {
    expect(basketSwitchPrompt(table, tableBasket, elsewhere)).toBe('table-order');
  });

  it('warns that ordering at the table would drop a basket from elsewhere', () => {
    expect(basketSwitchPrompt(table, otherBasket, here)).toBe('other-basket');
  });

  it('adds without asking for the same restaurant, an empty basket or no table', () => {
    expect(basketSwitchPrompt(table, tableBasket, here)).toBeNull();
    expect(basketSwitchPrompt(table, { merchantId: null, lineCount: 0 }, elsewhere)).toBeNull();
    expect(basketSwitchPrompt(null, tableBasket, elsewhere)).toBeNull();
  });
});

describe('isTableMenu', () => {
  it("is the table's menu while that table is active", () => {
    expect(isTableMenu(table, here, false)).toBe(true);
  });

  it('is the table menu as soon as a scan lands, before the table has started', () => {
    expect(isTableMenu(null, here, true)).toBe(true);
  });

  it("is a normal menu for another restaurant or with no table", () => {
    expect(isTableMenu(table, elsewhere, false)).toBe(false);
    expect(isTableMenu(null, here, false)).toBe(false);
  });
});

describe('tableOrderDoneState', () => {
  it('opens My orders on the All filter, with nothing to go back to', () => {
    expect(tableOrderDoneState()).toEqual({
      index: 0,
      routes: [{ name: 'Main', params: { screen: 'OrdersTab', params: { filter: 'All' } } }],
    });
  });
});

describe('tableOrderSteps', () => {
  it('marks the order sent, the restaurant preparing it, the table next', () => {
    expect(tableOrderSteps({ sent: 'Order sent', preparing: 'Being prepared', served: 'Brought to your table' })).toEqual([
      { key: 'sent', label: 'Order sent', state: 'done', icon: 'check' },
      { key: 'preparing', label: 'Being prepared', state: 'current', icon: 'store' },
      { key: 'served', label: 'Brought to your table', state: 'todo', icon: 'bag' },
    ]);
  });
});
