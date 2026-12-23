import type { CustomerOrder } from '../src/features/orders/customerOrder';
import { kitchenUpdateNotice, wantsKitchenUpdates } from '../src/features/orders/kitchenNotices';
import type { TrackingUpdate } from '../src/features/orders/trackingUpdates';

const order = (overrides: Partial<CustomerOrder> = {}): CustomerOrder => ({
  key: 'hash#182',
  orderId: 182,
  salesOrderID: '182&&_x',
  siteHash: 'hash',
  receiptCode: '182',
  restaurant: 'Main Outlet',
  placedAt: '2026-12-21T12:01:00',
  statusId: 6,
  status: 'Preparing',
  deliveryFee: 0,
  total: 987,
  items: [
    { id: '401&&_a', trackingId: '901&&_a', name: 'Coca Cola', quantity: 1, price: 987, discount: 0, status: 'Preparing' },
    { id: '402&&_b', trackingId: '902&&_b', name: 'Fries', quantity: 1, price: 300, discount: 0, status: 'Preparing' },
  ],
  ...overrides,
});

const update = (overrides: Partial<TrackingUpdate> = {}): TrackingUpdate => ({
  orderId: 182,
  statusName: 'Ready',
  trackItemId: null,
  isAll: true,
  siteHash: 'hash',
  reason: '',
  ...overrides,
});

describe('wantsKitchenUpdates', () => {
  it('listens while an order confirmed on this phone is with the kitchen', () => {
    expect(wantsKitchenUpdates(true, [{ status: 'confirmed' }], undefined)).toBe(true);
  });

  it('listens while My orders has an order still going', () => {
    expect(wantsKitchenUpdates(true, [], [order({ status: 'Out for delivery' })])).toBe(true);
  });

  it('does not listen for finished orders, for orders not yet answered, or signed out', () => {
    expect(wantsKitchenUpdates(true, [{ status: 'pending' }], [order({ status: 'Delivered' })])).toBe(false);
    expect(wantsKitchenUpdates(true, [], [order({ status: 'Preparing', waiting: true })])).toBe(false);
    expect(wantsKitchenUpdates(false, [{ status: 'confirmed' }], [order()])).toBe(false);
  });
});

describe('kitchenUpdateNotice', () => {
  it('names the restaurant when the whole order moves on, as the web does', () => {
    expect(kitchenUpdateNotice(order(), update())).toEqual({
      key: 'kitchen:hash#182:all:Ready',
      type: 'success',
      title: 'Order is ready',
      message: 'Main Outlet: Your order is ready.',
    });
  });

  it("words a shop's order for a shop", () => {
    const shop = order({ businessTypeId: 13, restaurant: 'Buzztill Market' });
    expect(kitchenUpdateNotice(shop, update({ statusName: 'Out for delivery' }))?.message).toBe(
      'Buzztill Market: Your order has left the store.',
    );
    expect(kitchenUpdateNotice(order({ restaurant: undefined }), update({ statusName: 'Out for delivery' }))?.message).toBe(
      'Your order has left the restaurant.',
    );
  });

  it('names the item when only one item moves on', () => {
    expect(kitchenUpdateNotice(order(), update({ trackItemId: 902, isAll: false, statusName: 'Cancelled', reason: 'Sold out' }))).toEqual({
      key: 'kitchen:hash#182:902:Cancelled',
      type: 'error',
      title: 'Order cancelled',
      message: 'Fries: Sold out',
    });
    expect(kitchenUpdateNotice(order(), update({ trackItemId: 901, isAll: false }))?.message).toBe('Coca Cola: Ready');
  });

  it('says nothing when nothing changed, or for an order it does not know', () => {
    expect(kitchenUpdateNotice(order({ status: 'Ready' }), update())).toBeNull();
    expect(kitchenUpdateNotice(undefined, update())).toBeNull();
    expect(kitchenUpdateNotice(order(), update({ statusName: 'Weird' }))).toBeNull();
  });

  it('gives the store reason when the whole order is cancelled', () => {
    expect(kitchenUpdateNotice(order(), update({ statusName: 'Cancelled', reason: 'Closing early' }))?.message).toBe(
      'Main Outlet: Closing early',
    );
  });
});
