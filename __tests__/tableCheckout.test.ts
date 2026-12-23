import {
  tableOrderSteps,
  tableOrderStage,
  tableNewOrder,
  isTableBasket,
  isTableMenu,
  basketSwitchPrompt,
  placeOrderStep,
  tableOrderDoneState,
  opensLiveOrder,
  tableTrackButton,
  tableLiveOrderState,
  tableToEndWhenServed,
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
  const labels = {
    sent: 'Order sent',
    accepted: 'Restaurant accepts',
    rejected: 'Not accepted',
    preparing: 'Being prepared',
    served: 'Brought to your table',
  };
  const states = (stage: Parameters<typeof tableOrderSteps>[1]) =>
    tableOrderSteps(labels, stage).map(step => `${step.key}:${step.state}`);

  it('marks the order sent, the restaurant preparing it, the table next, with no answer to follow', () => {
    expect(tableOrderSteps(labels, 'sent')).toEqual([
      { key: 'sent', label: 'Order sent', state: 'done', icon: 'check' },
      { key: 'preparing', label: 'Being prepared', state: 'current', icon: 'store' },
      { key: 'served', label: 'Brought to your table', state: 'todo', icon: 'bag' },
    ]);
  });

  it('waits for the restaurant to accept, then moves on to preparing', () => {
    expect(states('waiting')).toEqual(['sent:done', 'accept:current', 'preparing:todo', 'served:todo']);
    expect(states('accepted')).toEqual(['sent:done', 'accept:done', 'preparing:current', 'served:todo']);
  });

  it('crosses out the accept step when the restaurant refuses', () => {
    expect(tableOrderSteps(labels, 'rejected')[1]).toEqual({ key: 'accept', label: 'Not accepted', state: 'rejected', icon: 'store' });
  });
});

describe('tableOrderStage', () => {
  it('follows the order in progress, or says only that it was sent when there is none', () => {
    expect(tableOrderStage(undefined)).toBe('sent');
    expect(tableOrderStage({ status: 'pending' })).toBe('waiting');
    expect(tableOrderStage({ status: 'finalizing' })).toBe('waiting');
    expect(tableOrderStage({ status: 'confirmed' })).toBe('accepted');
    expect(tableOrderStage({ status: 'rejected' })).toBe('rejected');
  });
});

describe('tableNewOrder', () => {
  const line = {
    productId: 'p1',
    merchantId: here,
    name: 'Chicken Burger Fries',
    unitPrice: 645,
    quantity: 1,
  } as never;

  it('keeps the sent order on the phone, keyed for the answer that names its transit id', () => {
    const order = tableNewOrder(table, [line], { 'p1': { id: '7&&_p', name: 'Sep', amount: 258, percentage: 40, names: [] } } as never, {
      transitOrderId: 29,
      total: 387,
      tax: 0.7,
    }, (l: { productId: string }) => l.productId);
    expect(order).toMatchObject({
      siteHash: 'D5FaTazsmwM^',
      merchantId: here,
      storeName: 'mc',
      transit: true,
      transitOrderId: 29,
      orderId: 29,
      salesOrderID: '',
      receiptCode: '29',
      tableId: 39,
      delivery: null,
      subtotal: 6.45,
      discount: 2.58,
      savings: 2.58,
      tax: 0.7,
      total: 3.87,
      deliveryFee: 0,
      promoCodeIDs: ['7&&_p'],
      address: '',
    });
    expect(order?.items).toEqual([
      { key: 'p1', name: 'Chicken Burger Fries', qty: 1, unitPrice: 645, amount: 387, line },
    ]);
  });

  it("keeps the POS's table name from SelfCheckout, to show it in place of the link's table id", () => {
    const order = tableNewOrder(table, [line], {}, { transitOrderId: 40, total: 645, tableNumber: '5969' }, (l: { productId: string }) => l.productId);
    expect(order).toMatchObject({ tableId: 39, tableNumber: '5969' });
    expect(tableNewOrder(table, [line], {}, { transitOrderId: 40, total: 645 }, (l: { productId: string }) => l.productId)?.tableNumber).toBeUndefined();
  });

  it('keeps nothing when SelfCheckout gave no transit id: no answer could be matched to it', () => {
    expect(tableNewOrder(table, [line], {}, { transitOrderId: null, total: 645 }, (l: { productId: string }) => l.productId)).toBeNull();
  });
});

describe('once a table order is accepted', () => {
  it('opens its live order only then', () => {
    expect(opensLiveOrder('accepted')).toBe(true);
    expect(opensLiveOrder('sent')).toBe(false);
    expect(opensLiveOrder('waiting')).toBe(false);
    expect(opensLiveOrder('rejected')).toBe(false);
  });

  it('goes to the live order over My orders, so closing it lands on My orders', () => {
    expect(tableLiveOrderState('hash+A:350')).toEqual({
      index: 1,
      routes: [
        { name: 'Main', params: { screen: 'OrdersTab', params: { filter: 'All' } } },
        { name: 'LiveOrder', params: { orderKey: 'hash+A:350' } },
      ],
    });
  });
});

describe('tableToEndWhenServed (a served table order ends the visit)', () => {
  const before = { status: 'Ready' as const, table: 'Table 39', siteHash: 'D5FaTazsmwM^' };

  it("ends the order's own table, from the app's copy", () => {
    expect(tableToEndWhenServed(before, 'Delivered', { siteHash: 'hash+A', tableId: 21 }, table)).toEqual({ siteHash: 'hash+A', tableId: 21 });
  });

  it('ends the table here when the order is from this store and the copy is gone', () => {
    expect(tableToEndWhenServed(before, 'Delivered', undefined, table)).toEqual({ siteHash: table.siteHash, tableId: 39 });
  });

  it('leaves a table at another store alone', () => {
    expect(tableToEndWhenServed({ ...before, siteHash: 'other' }, 'Delivered', undefined, table)).toBeUndefined();
  });

  it('only when the order turns served, and only a table order', () => {
    expect(tableToEndWhenServed(before, 'Ready', undefined, table)).toBeUndefined();
    expect(tableToEndWhenServed({ ...before, status: 'Delivered' }, 'Delivered', undefined, table)).toBeUndefined();
    expect(tableToEndWhenServed({ ...before, table: undefined }, 'Delivered', undefined, table)).toBeUndefined();
    expect(tableToEndWhenServed(undefined, 'Delivered', undefined, table)).toBeUndefined();
  });
});

describe('tableTrackButton (Track order on the sent screen)', () => {
  it('waits, disabled, until the restaurant accepts', () => {
    expect(tableTrackButton('waiting')).toBe('waiting');
  });

  it('tracks once accepted', () => {
    expect(tableTrackButton('accepted')).toBe('track');
  });

  it('is not there when there is nothing to follow', () => {
    expect(tableTrackButton('rejected')).toBeNull();
    expect(tableTrackButton('sent')).toBeNull();
  });
});
