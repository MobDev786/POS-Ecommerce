import {
  migrateCheckout,
  orderAdded,
  orderDismissed,
  orderUpdated,
  ordersInProgressReducer,
  selectOpenOrders,
} from '../src/features/ordersInProgress/ordersInProgressSlice';
import { nextAction, orderKey, type OrderInProgress } from '../src/features/ordersInProgress/orderRules';
import { migrateRoot } from '../src/store/migrations';
import type { MerchantId, ProductId } from '../src/types';

const NOW = 1_800_000_000_000;

const order = (overrides: Partial<OrderInProgress> = {}): OrderInProgress =>
  ({
    key: orderKey('h', 57),
    siteHash: 'h',
    orderId: 57,
    status: 'pending',
    statusId: null,
    paymentDone: false,
    statusDone: false,
    createdAt: NOW,
    updatedAt: NOW,
    items: [],
    ...overrides,
  }) as OrderInProgress;

const line = { productId: '4.351.1|31' as ProductId, name: 'Burger', imageUrl: '', unitPrice: 900, quantity: 2 };

/** A checkout the old single-checkout version saved mid-order. */
const oldCheckout = (orderOverrides: Record<string, unknown>) => ({
  phase: 'waiting',
  merchantId: '4.351.1' as MerchantId,
  merchantName: 'Antalya Kebab',
  lines: [line],
  address: { addressLine1: 'Main St 1', recipientPhone: '+356 7900 0000' },
  orders: [
    {
      siteHash: 'hash A',
      outletId: 1,
      outletEnc: '1&&_x',
      salesOrderID: '57&&_abc',
      orderId: 57,
      receiptCode: 'R-57',
      total: 18,
      deliveryDone: true,
      paymentDone: false,
      statusDone: false,
      ...orderOverrides,
    },
  ],
});

describe('ordersInProgress slice', () => {
  it('adds the newest order first, replacing one with the same key', () => {
    let state = ordersInProgressReducer(undefined, orderAdded(order()));
    state = ordersInProgressReducer(state, orderAdded(order({ key: 'other', orderId: 58 })));
    state = ordersInProgressReducer(state, orderAdded(order({ receiptCode: 'again' })));
    expect(state.orders.map(o => o.key)).toEqual([orderKey('h', 57), 'other']);
    expect(state.orders[0].receiptCode).toBe('again');
  });

  it('updates an order and stamps the time', () => {
    const state = ordersInProgressReducer(
      { orders: [order()] },
      orderUpdated({ key: orderKey('h', 57), changes: { status: 'finalizing' }, now: NOW + 9 }),
    );
    expect(state.orders[0]).toMatchObject({ status: 'finalizing', updatedAt: NOW + 9 });
  });

  it('orderDismissed keeps an open order', () => {
    const open = ordersInProgressReducer({ orders: [order()] }, orderDismissed(orderKey('h', 57)));
    expect(open.orders).toHaveLength(1);
    const done = ordersInProgressReducer(
      { orders: [order({ status: 'confirmed', statusDone: true })] },
      orderDismissed(orderKey('h', 57)),
    );
    expect(done.orders).toHaveLength(0);
  });

  it('lists only open orders as open', () => {
    const state = { ordersInProgress: { orders: [order(), order({ key: 'x', status: 'rejected' })] } };
    expect(selectOpenOrders(state).map(o => o.key)).toEqual([orderKey('h', 57)]);
  });
});

describe('migrateCheckout', () => {
  it('carries a waiting order over as pending, with its lines', () => {
    const [migrated] = migrateCheckout(oldCheckout({}), NOW);
    expect(migrated).toMatchObject({
      key: 'hash+A:57',
      siteHash: 'hash+A',
      merchantId: '4.351.1',
      storeName: 'Antalya Kebab',
      salesOrderID: '57&&_abc',
      receiptCode: 'R-57',
      outletEnc: '1&&_x',
      total: 18,
      status: 'pending',
      address: 'Main St 1',
      phone: '+356 7900 0000',
    });
    expect(migrated.items).toEqual([
      expect.objectContaining({ name: 'Burger', qty: 2, unitPrice: 900, line }),
    ]);
  });

  it('keeps a paid order unposted, so a restart only posts its status', () => {
    const [migrated] = migrateCheckout(oldCheckout({ statusId: 6, paymentDone: true }), NOW);
    expect(migrated).toMatchObject({ status: 'pending', paymentDone: true, statusDone: false, statusId: 6 });
    expect(nextAction(migrated)).toBe('pay-and-post');
  });

  it('marks finished orders confirmed or rejected', () => {
    expect(migrateCheckout(oldCheckout({ statusId: 6, paymentDone: true, statusDone: true }), NOW)[0].status).toBe(
      'confirmed',
    );
    expect(migrateCheckout(oldCheckout({ statusId: 11, statusDone: true }), NOW)[0].status).toBe('rejected');
  });

  it('skips a store order that was never placed, and nothing at all', () => {
    expect(migrateCheckout(oldCheckout({ orderId: undefined, salesOrderID: undefined }), NOW)).toEqual([]);
    expect(migrateCheckout(undefined, NOW)).toEqual([]);
    expect(migrateCheckout({ phase: 'idle', orders: [] }, NOW)).toEqual([]);
  });
});

describe('migrateRoot', () => {
  it('shows a saved waiting order by its plain number, not T-24, and leaves receipts alone', () => {
    const saved = { ordersInProgress: { orders: [order({ receiptCode: 'T-24' }), order({ key: 'other', receiptCode: '183' })] } };
    const next = migrateRoot(saved, NOW);
    expect(next.ordersInProgress.orders.map(o => o.receiptCode)).toEqual(['24', '183']);
    expect(migrateRoot(next, NOW)).toEqual(next);
  });

  it('moves an old checkout into orders in progress and drops it', () => {
    const state = migrateRoot({ checkout: oldCheckout({}) } as never) as Record<string, unknown>;
    expect(state.checkout).toBeUndefined();
    expect((state.ordersInProgress as { orders: OrderInProgress[] }).orders).toHaveLength(1);
  });

  it('adds to the orders already saved, never twice', () => {
    const saved = { orders: [order({ key: 'hash+A:57' })] };
    const state = migrateRoot({ checkout: oldCheckout({}), ordersInProgress: saved } as never) as Record<string, unknown>;
    expect((state.ordersInProgress as { orders: OrderInProgress[] }).orders).toHaveLength(1);
  });

  const basketWith = () => ({
    merchantId: '4.351.1',
    merchantName: 'Antalya Kebab',
    merchantImageUrl: '',
    lines: [
      { ...line },
      { ...line, productId: '4.348.7|5' as ProductId, name: 'Water', merchantId: '4.348.7', merchantName: 'Cafe B' },
    ],
  });
  const productIds = (state: Record<string, unknown>) =>
    (state.basket as { lines: { productId: string }[] }).lines.map(l => l.productId);

  it('takes a carried order\'s lines out of the basket, so they are not ordered again', () => {
    const state = migrateRoot({ checkout: oldCheckout({}), basket: basketWith() } as never) as Record<string, unknown>;
    expect(productIds(state)).toEqual(['4.348.7|5']);
  });

  it('leaves the basket alone when the carried order was rejected', () => {
    const state = migrateRoot({
      checkout: oldCheckout({ statusId: 11, statusDone: true }),
      basket: basketWith(),
    } as never) as Record<string, unknown>;
    expect(productIds(state)).toEqual(['4.351.1|31', '4.348.7|5']);
  });
});
