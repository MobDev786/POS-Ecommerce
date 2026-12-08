import {
  applyStatus,
  findOrder,
  isOpen,
  missedRejections,
  nextAction,
  orderKey,
  ordersCard,
  rowActions,
  waitingInPanel,
  ordersSummary,
  orderDetailKey,
  pruneOrders,
  restoreLines,
  scenarioOf,
  sentAgo,
  stage,
  type OrderInProgress,
} from '../src/features/ordersInProgress/orderRules';
import type { MerchantId, ProductId } from '../src/types';

const NOW = 1_800_000_000_000;
const MIN = 60 * 1000;
const HOUR = 60 * MIN;

const makeOrder = (overrides: Partial<OrderInProgress> = {}): OrderInProgress => ({
  key: orderKey('hash+A', 57),
  siteHash: 'hash+A',
  merchantId: '4.351.1' as MerchantId,
  storeName: 'Antalya Kebab',
  salesOrderID: '57&&_abc',
  orderId: 57,
  receiptCode: 'R-57',
  outletEnc: '1&&_x',
  items: [],
  subtotal: 10,
  tax: 1.53,
  discount: 0,
  deliveryFee: 0,
  total: 10,
  promoCodeIDs: [],
  savings: 0,
  address: 'Main St 1',
  phone: '+356 7900 0000',
  status: 'pending',
  statusId: null,
  paymentDone: false,
  statusDone: false,
  error: '',
  createdAt: NOW,
  updatedAt: NOW,
  ...overrides,
});

describe('orderKey', () => {
  it('reads a siteHash with spaces as the "+" it was', () => {
    expect(orderKey('hash A', 57)).toBe('hash+A:57');
  });
});

describe('findOrder', () => {
  const a = makeOrder();
  const b = makeOrder({ key: orderKey('other', 57), siteHash: 'other' });

  it('matches the order id and the siteHash', () => {
    expect(findOrder([b, a], { orderId: 57, statusId: 6, siteHash: 'hash+A' })).toBe(a);
  });

  it("ignores another store's order with the same id", () => {
    expect(findOrder([b], { orderId: 57, statusId: 6, siteHash: 'hash+A' })).toBeNull();
  });

  it('matches when the event has no siteHash', () => {
    expect(findOrder([a], { orderId: 57, statusId: 6, siteHash: null })).toBe(a);
  });

  it('ignores an order that is not ours', () => {
    expect(findOrder([a], { orderId: 99, statusId: 6, siteHash: null })).toBeNull();
  });
});

describe('applyStatus', () => {
  it('records the answer', () => {
    expect(applyStatus(makeOrder(), 6, NOW + 1)).toMatchObject({ statusId: 6, updatedAt: NOW + 1 });
  });

  it('keeps the decision when a later event carries another status', () => {
    const accepted = makeOrder({ statusId: 6, status: 'attention' });
    expect(applyStatus(accepted, 14, NOW)).toBe(accepted);
    const rejected = makeOrder({ statusId: 11 });
    expect(applyStatus(rejected, 13, NOW)).toBe(rejected);
  });

  it('ignores an event for a settled order (our own status echoing back)', () => {
    const settled = makeOrder({ statusId: 6, statusDone: true });
    expect(applyStatus(settled, 11, NOW)).toBe(settled);
  });

  it('ignores the same status twice', () => {
    const answered = makeOrder({ statusId: 6 });
    expect(applyStatus(answered, 6, NOW)).toBe(answered);
  });
});

describe('nextAction', () => {
  it('pays and posts an accepted order', () => {
    expect(nextAction(makeOrder({ statusId: 6 }))).toBe('pay-and-post');
  });

  it('posts a rejection', () => {
    expect(nextAction(makeOrder({ statusId: 11 }))).toBe('post-rejected');
  });

  it('does nothing while waiting, or once posted', () => {
    expect(nextAction(makeOrder())).toBeNull();
    expect(nextAction(makeOrder({ statusId: 6, statusDone: true }))).toBeNull();
  });
});

describe('pruneOrders', () => {
  it('drops open orders after 6 hours and finished ones after 12', () => {
    const open = makeOrder({ updatedAt: NOW - 7 * HOUR });
    const openFresh = makeOrder({ key: 'b', updatedAt: NOW - 5 * HOUR });
    const done = makeOrder({ key: 'c', status: 'confirmed', statusDone: true, updatedAt: NOW - 11 * HOUR });
    const doneOld = makeOrder({ key: 'd', status: 'confirmed', statusDone: true, updatedAt: NOW - 13 * HOUR });
    expect(pruneOrders([open, openFresh, done, doneOld], NOW).map(o => o.key)).toEqual(['b', 'c']);
  });

  it('keeps a paid-but-not-posted order after 3 days', () => {
    const paid = makeOrder({ statusId: 6, paymentDone: true, updatedAt: NOW - 72 * HOUR });
    expect(pruneOrders([paid], NOW)).toEqual([paid]);
  });
});

describe('missedRejections', () => {
  it('marks an open order the sales log says is cancelled (13) as rejected', () => {
    const changed = missedRejections([makeOrder()], [{ orderId: 57, siteHash: 'hash+A', statusId: 13 }], NOW + 5);
    expect(changed).toEqual([
      expect.objectContaining({ status: 'rejected', statusId: 11, statusDone: true, updatedAt: NOW + 5 }),
    ]);
  });

  it('leaves a paid order, an accepted log entry and another store alone', () => {
    const paid = makeOrder({ paymentDone: true });
    expect(missedRejections([paid], [{ orderId: 57, siteHash: 'hash+A', statusId: 11 }], NOW)).toEqual([]);
    expect(missedRejections([makeOrder()], [{ orderId: 57, siteHash: 'hash+A', statusId: 6 }], NOW)).toEqual([]);
    expect(missedRejections([makeOrder()], [{ orderId: 57, siteHash: 'other', statusId: 11 }], NOW)).toEqual([]);
  });

  it('only looks at open orders', () => {
    const done = makeOrder({ status: 'confirmed', statusDone: true });
    expect(missedRejections([done], [{ orderId: 57, siteHash: 'hash+A', statusId: 14 }], NOW)).toEqual([]);
  });
});

describe('isOpen', () => {
  it('is open while pending, finalizing or needing attention', () => {
    expect(['pending', 'finalizing', 'attention'].every(status => isOpen(makeOrder({ status: status as never })))).toBe(true);
    expect(isOpen(makeOrder({ status: 'confirmed' }))).toBe(false);
    expect(isOpen(makeOrder({ status: 'rejected' }))).toBe(false);
  });
});

describe('stage', () => {
  it('is pending, then slow after 10 minutes', () => {
    expect(stage(makeOrder(), NOW + 9 * MIN).id).toBe('pending');
    expect(stage(makeOrder(), NOW + 11 * MIN).id).toBe('slow');
  });

  it('follows the status once answered', () => {
    expect(stage(makeOrder({ status: 'finalizing' }), NOW)).toEqual({ id: 'finalizing', step: 2 });
    expect(stage(makeOrder({ status: 'confirmed' }), NOW)).toEqual({ id: 'confirmed', step: 4 });
    expect(stage(makeOrder({ status: 'rejected' }), NOW)).toEqual({ id: 'rejected', step: 1, failed: true });
    expect(stage(makeOrder({ status: 'attention', statusId: 6 }), NOW)).toEqual({ id: 'attention', step: 2 });
    expect(stage(makeOrder({ status: 'attention', statusId: 11 }), NOW)).toEqual({ id: 'attention', step: 1 });
  });
});

describe('scenarioOf', () => {
  it('is cancelled when any order was not accepted', () => {
    expect(scenarioOf([makeOrder({ status: 'confirmed' }), makeOrder({ status: 'rejected' })])).toBe('cancelled');
  });
  it('is completed when every order is confirmed', () => {
    expect(scenarioOf([makeOrder({ status: 'confirmed' })])).toBe('completed');
  });
  it('is completing while an accepted order is being paid', () => {
    expect(scenarioOf([makeOrder({ status: 'finalizing' }), makeOrder()])).toBe('completing');
  });
  it('is waiting otherwise, and with no orders', () => {
    expect(scenarioOf([makeOrder()])).toBe('waiting');
    expect(scenarioOf([])).toBe('waiting');
  });
});

describe('sentAgo', () => {
  it('says just now, then minutes, then hours', () => {
    expect(sentAgo(NOW, NOW + 30 * 1000)).toEqual({ key: 'justNow', count: 0 });
    expect(sentAgo(NOW, NOW + 5 * MIN)).toEqual({ key: 'minutesAgo', count: 5 });
    expect(sentAgo(NOW, NOW + 2 * HOUR + MIN)).toEqual({ key: 'hoursAgo', count: 2 });
  });
});

describe('restoreLines', () => {
  it('gives back the ordered lines with their quantities', () => {
    const line = { productId: '4.351.1|31' as ProductId, name: 'Burger', imageUrl: '', unitPrice: 900, quantity: 1 };
    const order = makeOrder({
      items: [
        { key: 'a', name: 'Burger', qty: 2, unitPrice: 900, amount: 1800, line },
        { key: 'b', name: 'Gone', qty: 0, unitPrice: 100, amount: 0, line: { ...line, name: 'Gone' } },
      ],
    });
    expect(restoreLines(order)).toEqual([{ ...line, quantity: 2 }]);
  });
});

describe('ordersSummary', () => {
  it('counts the open orders', () => {
    const summary = ordersSummary([makeOrder(), makeOrder({ key: 'b', storeName: 'Pizza' })]);
    expect(summary).toMatchObject({ title: '2 orders in progress', alert: false, dismissible: false });
  });

  it('asks the customer to look when an order needs them', () => {
    expect(ordersSummary([makeOrder(), makeOrder({ key: 'b', status: 'rejected' })])).toMatchObject({
      title: 'Order update · tap to see',
      alert: true,
    });
  });

  it("shows the latest answer once nothing is open, and can be dismissed", () => {
    expect(ordersSummary([makeOrder({ status: 'confirmed' })])).toMatchObject({
      title: 'Confirmed · being prepared',
      subtitle: 'Antalya Kebab · #R-57',
      dismissible: true,
    });
  });

  it('is nothing without orders', () => {
    expect(ordersSummary([])).toBeNull();
  });
});

describe('ordersCard', () => {
  it('shows nothing without orders in progress', () => {
    expect(ordersCard([])).toBeNull();
  });

  it('keeps the one-order card for a single order', () => {
    const order = makeOrder({ status: 'confirmed' });
    expect(ordersCard([order])).toEqual({ kind: 'single', summary: ordersSummary([order]) });
  });

  it('counts two or more orders, whatever their state', () => {
    expect(ordersCard([makeOrder(), makeOrder({ key: 'b', status: 'confirmed' })])).toEqual({
      kind: 'multiple',
      count: 2,
      title: 'Orders in progress',
      alert: false,
    });
  });

  it('flags the count card when one of the orders needs the customer', () => {
    expect(ordersCard([makeOrder(), makeOrder({ key: 'b', status: 'rejected' })])).toMatchObject({
      kind: 'multiple',
      alert: true,
    });
  });
});

describe('orderDetailKey', () => {
  it('names the order as My orders does: store then order id', () => {
    expect(orderDetailKey(makeOrder({ siteHash: 'hash+A', orderId: 57 }))).toBe('hash+A#57');
  });
});

describe('rowActions', () => {
  it('offers what the web offers at each stage', () => {
    expect(rowActions('pending', { hasItems: true, canContact: true })).toEqual([]);
    expect(rowActions('finalizing', { hasItems: true, canContact: true })).toEqual([]);
    expect(rowActions('slow', { hasItems: true, canContact: true })).toEqual(['support']);
    expect(rowActions('attention', { hasItems: true, canContact: true })).toEqual(['retry', 'support']);
    expect(rowActions('rejected', { hasItems: true, canContact: true })).toEqual(['reorder', 'dismiss']);
    expect(rowActions('confirmed', { hasItems: true, canContact: true })).toEqual(['track', 'dismiss']);
  });

  it('leaves out putting items back when there are none, and support without a contact', () => {
    expect(rowActions('rejected', { hasItems: false, canContact: true })).toEqual(['dismiss']);
    expect(rowActions('attention', { hasItems: true, canContact: false })).toEqual(['retry']);
  });
});

describe('waitingInPanel', () => {
  it('counts the orders still being decided or confirmed', () => {
    expect(
      waitingInPanel([
        makeOrder(),
        makeOrder({ key: 'b', status: 'finalizing' }),
        makeOrder({ key: 'c', status: 'confirmed' }),
        makeOrder({ key: 'd', status: 'attention' }),
      ]),
    ).toBe(2);
  });
});
