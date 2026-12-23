import type { KitchenStatus } from '../src/features/orders/orderTracking';
import {
  ACCEPT_WINDOW_MS,
  findLocalAccepted,
  localAcceptedOrder,
  localTrackedOrder,
  onOrdersCard,
  applyStatus,
  expiresIn,
  localWaitingOrders,
  localOrders,
  withLocalOrders,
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
  showsOrderList,
  ordersFailureView,
  opensTracking,
  orderScreen,
  transitKey,
  answerOrder,
  timedOutOrders,
  orderIdentity,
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

  it('ignores an event that names no store: an order id is only unique within one', () => {
    expect(findOrder([a], { orderId: 57, statusId: 6, siteHash: null })).toBeNull();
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

  it('keeps an unanswered order past 5 minutes: it is timed out, not dropped', () => {
    const stale = makeOrder({ key: 'stale', createdAt: NOW - 5 * MIN, updatedAt: NOW - MIN });
    expect(pruneOrders([stale], NOW).map(o => o.key)).toEqual(['stale']);
  });

  it('keeps an order past 5 minutes once the restaurant has answered it', () => {
    const old = NOW - 20 * MIN;
    const accepted = makeOrder({ key: 'accepted', statusId: 6, createdAt: old });
    const finalizing = makeOrder({ key: 'finalizing', status: 'finalizing', statusId: 6, createdAt: old });
    const attention = makeOrder({ key: 'attention', status: 'attention', statusId: 6, createdAt: old });
    const rejectedUnposted = makeOrder({ key: 'rejected', statusId: 11, createdAt: old });
    const paid = makeOrder({ key: 'paid', paymentDone: true, createdAt: old });
    expect(pruneOrders([accepted, finalizing, attention, rejectedUnposted, paid], NOW).map(o => o.key)).toEqual([
      'accepted',
      'finalizing',
      'attention',
      'rejected',
      'paid',
    ]);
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

describe('the app\'s own copy of an accepted order', () => {
  const accepted = makeOrder({
    status: 'confirmed',
    statusId: 6,
    orderId: 347,
    salesOrderID: '347&&_x',
    receiptCode: '183',
    transit: true,
    transitOrderId: 26,
    total: 19.74,
    items: [
      { key: 'p1', name: 'Sprite, 330ml', qty: 1, unitPrice: 1645, amount: 987, line: {} as never },
    ],
  });

  it('is shown as My orders would show it, preparing until the kitchen says more', () => {
    const order = localAcceptedOrder(accepted);
    expect(order).toMatchObject({
      key: 'hash+A#347',
      orderId: 347,
      receiptCode: '183',
      restaurant: 'Antalya Kebab',
      status: 'Preparing',
      total: 1974,
      address: 'Main St 1',
    });
    expect(order.waiting).toBeFalsy();
    expect(order.items).toEqual([expect.objectContaining({ name: 'Sprite, 330ml', quantity: 1, price: 987 })]);
    expect(localAcceptedOrder({ ...accepted, kitchen: 'Ready' }).status).toBe('Ready');
    expect(order.businessTypeId).toBe(4);
    expect(localAcceptedOrder({ ...accepted, merchantId: '13.349.512' as MerchantId }).businessTypeId).toBe(13);
    expect(localAcceptedOrder({ ...accepted, merchantId: '' as MerchantId }).businessTypeId).toBeUndefined();
    // Served in store is not delivered: an online order stops at Ready, a table order is served.
    expect(localAcceptedOrder({ ...accepted, kitchen: 'Delivered' }).status).toBe('Ready');
    expect(localAcceptedOrder({ ...accepted, tableId: 21 }).status).toBe('Preparing');
    expect(localAcceptedOrder({ ...accepted, tableId: 21, kitchen: 'Delivered' }).status).toBe('Delivered');
    expect(localAcceptedOrder({ ...accepted, kitchen: 'Cancelled', kitchenReason: 'Out of stock' })).toMatchObject({
      status: 'Cancelled',
      reason: 'Out of stock',
    });
  });

  it('is found by the key the Track button uses, only once accepted', () => {
    expect(findLocalAccepted([accepted], 'hash A#347')?.key).toBe(accepted.key);
    expect(findLocalAccepted([{ ...accepted, status: 'pending' }], 'hash+A#347')).toBeUndefined();
    expect(findLocalAccepted([accepted], 'hash+A#1')).toBeUndefined();
  });

  it('is what a kitchen update is about, by sale id (and store when named)', () => {
    expect(localTrackedOrder([accepted], { orderId: 347, siteHash: null })?.key).toBe(accepted.key);
    expect(localTrackedOrder([accepted], { orderId: 347, siteHash: 'hash+A' })?.key).toBe(accepted.key);
    expect(localTrackedOrder([accepted], { orderId: 347, siteHash: 'other' })).toBeUndefined();
    expect(localTrackedOrder([{ ...accepted, status: 'rejected' }], { orderId: 347, siteHash: null })).toBeUndefined();
  });
});

describe('onOrdersCard', () => {
  it('drops an accepted order: My orders follows it from there', () => {
    const orders = [
      makeOrder({ key: 'a', status: 'confirmed' }),
      makeOrder({ key: 'b', status: 'pending' }),
      makeOrder({ key: 'c', status: 'rejected' }),
      makeOrder({ key: 'd', status: 'finalizing' }),
      makeOrder({ key: 'e', status: 'attention' }),
    ];
    expect(onOrdersCard(orders).map(order => order.key)).toEqual(['b', 'c', 'd', 'e']);
  });
});

describe('stage', () => {
  it('is pending, then slow after 3 minutes', () => {
    expect(stage(makeOrder(), NOW + 2 * MIN).id).toBe('pending');
    expect(stage(makeOrder(), NOW + 4 * MIN).id).toBe('slow');
  });

  it('says a timed-out order was cancelled for no answer, with the buttons of a rejection', () => {
    expect(stage(makeOrder({ status: 'rejected', timedOut: true }), NOW)).toEqual({
      id: 'rejected',
      step: 1,
      failed: true,
      timedOut: true,
    });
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

  it("follows a confirmed order's kitchen status once My orders knows it", () => {
    const order = makeOrder({ status: 'confirmed' });
    const at = (status: KitchenStatus) => ordersSummary([order], () => status);
    expect(at('Preparing')).toMatchObject({ title: 'Confirmed · being prepared', look: 'accepted' });
    expect(at('Ready')).toMatchObject({ title: 'Your order is ready', look: 'accepted', dismissible: true });
    expect(at('Out for delivery')).toMatchObject({ title: 'Your order is on the way', look: 'accepted' });
    expect(at('Delivered')).toMatchObject({ title: 'Order delivered', look: 'accepted' });
    expect(at('Cancelled')).toMatchObject({ title: 'Order cancelled', look: 'alert', alert: true });
  });

  it('asks My orders about the confirmed order by its key there', () => {
    const order = makeOrder({ status: 'confirmed' });
    const asked: string[] = [];
    ordersSummary([order], key => {
      asked.push(key);
      return undefined;
    });
    expect(asked).toEqual([orderDetailKey(order)]);
  });
});

describe('ordersCard', () => {
  it('shows nothing without orders in progress', () => {
    expect(ordersCard([])).toBeNull();
  });

  it('keeps the one-order card for a single order', () => {
    const order = makeOrder({ status: 'confirmed' });
    expect(ordersCard([order])).toEqual({ kind: 'single', summary: ordersSummary([order]), order });
  });

  it("gives the one-order card the kitchen's status", () => {
    const order = makeOrder({ status: 'confirmed' });
    const card = ordersCard([order], () => 'Ready');
    expect(card?.kind === 'single' && card.summary.title).toBe('Your order is ready');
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

describe('expiresIn', () => {
  it('is the time until the first waiting order reaches 5 minutes', () => {
    const orders = [
      makeOrder({ key: 'a', createdAt: NOW - MIN }),
      makeOrder({ key: 'b', createdAt: NOW - 3 * MIN }),
      makeOrder({ key: 'c', status: 'finalizing', statusId: 6, createdAt: NOW - 4 * MIN }),
    ];
    expect(ACCEPT_WINDOW_MS).toBe(5 * MIN);
    expect(expiresIn(orders, NOW)).toBe(2 * MIN);
  });

  it('is null when nothing is waiting, and 0 for one already due', () => {
    expect(expiresIn([makeOrder({ status: 'confirmed', statusDone: true })], NOW)).toBeNull();
    expect(expiresIn([makeOrder({ createdAt: NOW - 6 * MIN })], NOW)).toBe(0);
  });
});

describe('localWaitingOrders', () => {
  const waiting = makeOrder({
    createdAt: Date.UTC(2026, 11, 11, 9, 5),
    total: 12.5,
    deliveryFee: 2,
    items: [
      {
        key: 'kebab',
        name: 'Kebab',
        qty: 2,
        unitPrice: 525,
        amount: 1050,
        line: {} as never,
      },
    ],
  });

  it("shows an order still with the restaurant that the server's list does not have yet", () => {
    const [row] = localWaitingOrders([waiting], [], waiting.createdAt + MIN);
    expect(row).toMatchObject({
      key: 'hash+A#57',
      orderId: 57,
      receiptCode: 'R-57',
      restaurant: 'Antalya Kebab',
      statusId: 12,
      statusName: 'Waiting for the restaurant',
      address: 'Main St 1',
      total: 1250,
      deliveryFee: 200,
      items: [{ id: 'kebab', name: 'Kebab', quantity: 2, price: 1050, discount: 0 }],
    });
    expect(row.placedAt).toMatch(/^2026-12-11T\d{2}:05/);
  });

  it('leaves out one the server lists, and any order no longer waiting', () => {
    const answered = makeOrder({ key: 'x', orderId: 58, status: 'confirmed', statusDone: true });
    expect(localWaitingOrders([waiting, answered], ['hash A#57'], waiting.createdAt + MIN)).toEqual([]);
  });

  it('says so once the wait has passed 3 minutes', () => {
    const [row] = localWaitingOrders([makeOrder({ createdAt: NOW - 4 * MIN })], [], NOW);
    expect(row.statusName).toBe('Still waiting for the restaurant');
  });

  it("carries its store's business type, and says store for a shop's order", () => {
    expect(localWaitingOrders([waiting], [], waiting.createdAt + MIN)[0].businessTypeId).toBe(4);
    const shop = makeOrder({ merchantId: '13.349.512' as MerchantId, createdAt: NOW - MIN });
    const [row] = localWaitingOrders([shop], [], NOW);
    expect(row.businessTypeId).toBe(13);
    expect(row.statusName).toBe('Waiting for the store');
    expect(localWaitingOrders([{ ...shop, createdAt: NOW - 4 * MIN }], [], NOW)[0].statusName).toBe('Still waiting for the store');
  });
});

describe('showsOrderList', () => {
  const second = { key: orderKey('hash+A', 58), orderId: 58 };

  it('is hidden for one order the screen above already describes', () => {
    expect(showsOrderList([makeOrder()], NOW, true)).toBe(false);
    expect(showsOrderList([makeOrder({ status: 'finalizing' })], NOW, true)).toBe(false);
    expect(showsOrderList([makeOrder({ status: 'confirmed' })], NOW, true)).toBe(false);
  });

  it('shows two or more orders, so each can be told apart', () => {
    expect(showsOrderList([makeOrder(), makeOrder(second)], NOW, true)).toBe(true);
  });

  it('shows one order the customer has to act on, as only its row offers the button', () => {
    expect(showsOrderList([makeOrder({ status: 'attention' })], NOW, true)).toBe(true);
    const item = { productId: '1' as ProductId, name: 'Kebab', qty: 1, amount: 8 } as unknown as OrderInProgress['items'][number];
    expect(showsOrderList([makeOrder({ status: 'rejected', items: [item] })], NOW, true)).toBe(true);
    expect(showsOrderList([makeOrder({ createdAt: NOW - 11 * MIN })], NOW, true)).toBe(true);
  });

  it('hides a slow order when there is no support address to write to', () => {
    expect(showsOrderList([makeOrder({ createdAt: NOW - 11 * MIN })], NOW, false)).toBe(false);
  });

  it('shows nothing with no orders', () => {
    expect(showsOrderList([], NOW, true)).toBe(false);
  });
});

describe('ordersFailureView', () => {
  it('shows the failure as a notice above orders still waiting on this phone', () => {
    expect(ordersFailureView(true, 1)).toBe('notice');
  });

  it('shows the failure in place of the list, inside the page, when nothing is listed', () => {
    expect(ordersFailureView(true, 0)).toBe('panel');
  });

  it('shows no failure when the list loaded', () => {
    expect(ordersFailureView(false, 2)).toBe('none');
    expect(ordersFailureView(false, 0)).toBe('none');
  });
});

describe('opensTracking', () => {
  it('opens tracking for an order the restaurant has not confirmed, as the server may not list it yet', () => {
    expect(opensTracking(makeOrder({ status: 'pending' }))).toBe(true);
    expect(opensTracking(makeOrder({ status: 'finalizing' }))).toBe(true);
    expect(opensTracking(makeOrder({ status: 'attention' }))).toBe(true);
    expect(opensTracking(makeOrder({ status: 'rejected' }))).toBe(true);
  });

  it('opens the order details once the restaurant confirmed it', () => {
    expect(opensTracking(makeOrder({ status: 'confirmed' }))).toBe(false);
  });
});

describe('orderIdentity', () => {
  it('names the store and the receipt number', () => {
    expect(orderIdentity(makeOrder({ storeName: 'Antalya Kebab Luqa', receiptCode: '174' }))).toEqual({
      store: 'Antalya Kebab Luqa',
      code: '174',
    });
  });

  it('falls back to the order id when there is no receipt number yet', () => {
    expect(orderIdentity(makeOrder({ receiptCode: '', orderId: 57 })).code).toBe('57');
  });

  it("calls a nameless store the restaurant or the store, by what it sells", () => {
    expect(orderIdentity(makeOrder({ storeName: '' })).store).toBe('The restaurant');
    expect(orderIdentity(makeOrder({ storeName: '', merchantId: '13.349.512' as MerchantId })).store).toBe('The store');
  });
});

describe('orderScreen (where tapping an order in progress goes)', () => {
  it('opens the live progress of an order still under way', () => {
    const order = makeOrder({ status: 'pending' });
    expect(orderScreen(order)).toEqual({ name: 'WaitingForRestaurant', params: { keys: [order.key] } });
  });

  it('opens the live order once the restaurant confirmed it', () => {
    const order = makeOrder({ status: 'confirmed' });
    expect(orderScreen(order)).toEqual({ name: 'LiveOrder', params: { orderKey: orderDetailKey(order) } });
  });
});

describe('ordersCard for one order', () => {
  it('carries the order, so tapping the card can open it', () => {
    const order = makeOrder();
    const card = ordersCard([order]);
    expect(card?.kind === 'single' && card.order).toBe(order);
  });
});

const transitOrder = (overrides: Partial<OrderInProgress> = {}) =>
  makeOrder({
    key: transitKey('hash+A', 24),
    transit: true,
    transitOrderId: 24,
    orderId: 24,
    salesOrderID: '',
    receiptCode: '24',
    delivery: { outletID: '1&&_x', siteHash: 'hash+A', recipientName: 'Sam' },
    ...overrides,
  });

describe('transit orders (the web transit flow)', () => {
  it('keys a transit order by its transit id, the store normalised', () => {
    expect(transitKey('hash A', 24)).toBe('hash+A:T24');
  });

  it('matches an answer by transit id and store, never a normal order with the same number', () => {
    const normal = makeOrder({ key: orderKey('hash+A', 24), orderId: 24, salesOrderID: '24&&_n' });
    const transit = transitOrder();
    const event = { orderId: 57, transitOrderId: 24, salesOrderID: '57&&_g', statusId: 6, siteHash: 'hash+A', receiptCode: 'R-57' };
    expect(findOrder([normal, transit], event)).toBe(transit);
    expect(findOrder([normal, transit], { ...event, siteHash: 'other' })).toBeNull();
    expect(findOrder([transit], { orderId: 24, statusId: 6, siteHash: 'hash+A' })).toBeNull();
  });

  it('takes the sale and receipt the POS created with the answer', () => {
    const event = { orderId: 57, transitOrderId: 24, salesOrderID: '57&&_g', statusId: 6, siteHash: 'hash+A', receiptCode: 'R-57' };
    expect(answerOrder(transitOrder(), event, NOW + 1)).toMatchObject({
      statusId: 6,
      salesOrderID: '57&&_g',
      receiptCode: 'R-57',
      updatedAt: NOW + 1,
    });
  });

  it('encodes a bare sale id for the sale APIs, as the web does', () => {
    const event = { orderId: 57, transitOrderId: 24, salesOrderID: '57', statusId: 6, siteHash: 'hash+A', receiptCode: '' };
    expect(answerOrder(transitOrder(), event, NOW).salesOrderID).toMatch(/^57&&_.+/);
  });

  it('keeps the plain number 24 when the answer brings no receipt', () => {
    const event = { orderId: 0, transitOrderId: 24, salesOrderID: null, statusId: 11, siteHash: 'hash+A', receiptCode: '' };
    expect(answerOrder(transitOrder(), event, NOW)).toMatchObject({ statusId: 11, salesOrderID: '', receiptCode: '24' });
  });

  it('pays and posts an accepted transit order with a sale; settles one without a sale here', () => {
    expect(nextAction(transitOrder({ statusId: 6, salesOrderID: '57&&_g' }))).toBe('pay-and-post');
    expect(nextAction(transitOrder({ statusId: 6 }))).toBe('transit-confirmed');
    expect(nextAction(transitOrder({ statusId: 11, salesOrderID: '57&&_g' }))).toBe('post-rejected');
    expect(nextAction(transitOrder({ statusId: 11 }))).toBe('transit-rejected');
    expect(nextAction(transitOrder())).toBeNull();
  });

  it('times out an order nobody answered within 5 minutes, as a rejection', () => {
    const due = transitOrder({ createdAt: NOW - 5 * MIN });
    const young = transitOrder({ key: 'young', createdAt: NOW - 4 * MIN });
    const answered = transitOrder({ key: 'answered', statusId: 6, createdAt: NOW - 9 * MIN });
    expect(timedOutOrders([due, young, answered], NOW)).toEqual([
      { ...due, statusId: 11, timedOut: true, updatedAt: NOW },
    ]);
  });

  it('keys a waiting transit order apart from a sale with the same number', () => {
    expect(orderDetailKey(transitOrder())).toBe('hash+A#T24');
    expect(orderDetailKey(transitOrder({ salesOrderID: '57&&_g', orderId: 57 }))).toBe('hash+A#57');
    const [row] = localWaitingOrders([transitOrder()], ['hash+A#24'], NOW);
    expect(row).toMatchObject({ key: 'hash+A#T24', receiptCode: '24', status: 'Preparing', waiting: true });
  });

  it('leaves transit orders out of the sales-log catch-up: they have no sale yet', () => {
    const logs = [{ orderId: 24, siteHash: 'hash+A', statusId: 11 }];
    expect(missedRejections([transitOrder()], logs, NOW)).toEqual([]);
  });
});

describe('a table order (SelfCheckout)', () => {
  const tableOrder = (overrides: Partial<OrderInProgress> = {}) =>
    transitOrder({
      key: transitKey('hash+A', 29),
      transitOrderId: 29,
      orderId: 29,
      receiptCode: '29',
      delivery: null,
      tableId: 21,
      ...overrides,
    });

  it('takes any answer but a refusal as accepted: the POS answers a table order with 3', () => {
    const event = { orderId: 350, transitOrderId: 29, salesOrderID: '350', statusId: 3, siteHash: 'hash+A', receiptCode: '' };
    expect(answerOrder(tableOrder(), event, NOW)).toMatchObject({ statusId: 6, orderId: 350 });
    expect(answerOrder(tableOrder(), { ...event, statusId: 11 }, NOW).statusId).toBe(11);
  });

  it('pays and posts nothing once answered: the bill is settled at the table', () => {
    expect(nextAction(tableOrder({ statusId: 6, salesOrderID: '350&&_g' }))).toBe('transit-confirmed');
    expect(nextAction(tableOrder({ statusId: 11, salesOrderID: '350&&_g' }))).toBe('transit-rejected');
    expect(nextAction(tableOrder())).toBeNull();
  });

  it('opens its own confirmation, not the delivery screens', () => {
    const order = tableOrder({
      storeName: 'Antalya Kebab Luqa',
      total: 3.87,
      items: [{ key: 'burger', name: 'Burger', qty: 2, unitPrice: 300, amount: 387, line: {} as never }],
    });
    expect(orderScreen(order)).toEqual({
      name: 'TableOrderSent',
      params: { orderKey: order.key, tableId: 21, restaurantName: 'Antalya Kebab Luqa', reference: '#29', itemCount: 2, total: 387 },
    });
    expect(orderScreen({ ...order, status: 'confirmed' }).name).toBe('TableOrderSent');
    expect(orderScreen({ ...order, tableNumber: '5969' }).params).toMatchObject({ tableId: 21, tableNumber: '5969' });
  });
});

describe('an order nobody accepted in 5 minutes', () => {
  it('leaves the phone once it has been timed out', () => {
    const timedOut = transitOrder({ status: 'rejected', statusId: 11, statusDone: true, timedOut: true });
    const refused = transitOrder({ key: 'refused', status: 'rejected', statusId: 11, statusDone: true });
    expect(pruneOrders([timedOut, refused], NOW).map(o => o.key)).toEqual(['refused']);
  });
});

describe("My orders' rows from this phone", () => {
  const placed = (minutesAgo: number, overrides: Partial<OrderInProgress> = {}) =>
    transitOrder({ createdAt: NOW - minutesAgo * MIN, updatedAt: NOW - minutesAgo * MIN, ...overrides });

  it('shows an order from the moment it is placed until 5 minutes pass unanswered', () => {
    expect(localOrders([placed(1)], [], NOW).map(row => row.key)).toEqual(['hash+A#T24']);
    expect(localOrders([placed(5)], [], NOW)).toEqual([]);
  });

  it("keeps an accepted order the server's list does not have, and drops it once listed", () => {
    const accepted = placed(20, { status: 'confirmed', statusId: 6, statusDone: true, salesOrderID: '348&&_g', orderId: 348 });
    expect(localOrders([accepted], [], NOW)).toEqual([expect.objectContaining({ key: 'hash+A#348', status: 'Preparing' })]);
    expect(localOrders([accepted], ['hash A#348'], NOW)).toEqual([]);
  });

  it("names the table on a table order's row, waiting or accepted", () => {
    expect(localOrders([placed(1, { tableId: 21 })], [], NOW)[0].table).toBe('Table 21');
    const accepted = placed(3, { tableId: 21, status: 'confirmed', statusId: 6, statusDone: true });
    expect(localOrders([accepted], [], NOW)[0].table).toBe('Table 21');
    expect(localOrders([accepted], [], NOW)[0].tableNumber).toBe('21');
    expect(localOrders([placed(1)], [], NOW)[0].table).toBeUndefined();
  });

  it("names the table as the POS does once SelfCheckout gave its name, not by the link's id", () => {
    const row = localOrders([placed(1, { tableId: 21, tableNumber: '5969' })], [], NOW)[0];
    expect(row).toMatchObject({ table: 'Table 5969', tableNumber: '5969' });
  });

  it('leaves out refused and timed-out orders', () => {
    const refused = placed(2, { status: 'rejected', statusId: 11, statusDone: true });
    expect(localOrders([refused], [], NOW)).toEqual([]);
  });

  it("mixes them into the server's list by the time they were placed, newest first", () => {
    const row = (key: string, placedAt: string) => ({ key, placedAt }) as never;
    const merged = withLocalOrders(
      [row('local-new', '2026-12-21T19:30:00'), row('local-old', '2026-12-21T09:00:00')],
      [row('server-mid', '2026-12-21T12:01:00'), row('server-old', '2026-12-20T08:00:00')],
    );
    expect(merged.map((order: { key: string }) => order.key)).toEqual(['local-new', 'server-mid', 'local-old', 'server-old']);
  });
});
