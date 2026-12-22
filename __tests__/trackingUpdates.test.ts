import { ORDER_279 } from '../src/services/mock/salesLogsSample';
import { mapSalesLogs } from '../src/services/remote/mappers/salesLogs';
import { applyTrackingUpdate, findTrackedOrder, parseTrackingUpdated, type TrackingUpdate } from '../src/features/orders/trackingUpdates';

const HASH = 'ya4qiSVBBQo+KIObs6LsQrYzNtCiwk2N';
const orders = () => mapSalesLogs({ tracks: [ORDER_279] });
const update = (over: Partial<TrackingUpdate>): TrackingUpdate => ({
  orderId: 279,
  statusName: 'Ready',
  trackItemId: null,
  isAll: true,
  siteHash: HASH,
  reason: '',
  ...over,
});

describe('parseTrackingUpdated', () => {
  it('parses each spelling', () => {
    const parsed = {
      orderId: 279,
      statusName: 'Ready',
      trackItemId: 304,
      isAll: false,
      siteHash: 'a+b',
      reason: '',
    };
    expect(
      parseTrackingUpdated({ salesOrderId: '279&&_x', orderStatusName: 'Ready', trackItemId: 304, isAll: false, siteHash: 'a b' }),
    ).toEqual(parsed);
    expect(
      parseTrackingUpdated({ SalesOrderId: 279, OrderStatusName: 'Ready', TrackItemId: '304&&_y', IsAll: false, SiteHash: 'a+b' }),
    ).toEqual(parsed);
  });

  it('drops an event without an order id or a status name', () => {
    expect(parseTrackingUpdated({ orderStatusName: 'Ready' })).toBeNull();
    expect(parseTrackingUpdated({ salesOrderId: 279, orderStatusName: ' ' })).toBeNull();
    expect(parseTrackingUpdated(null)).toBeNull();
  });

  it('reads a missing item id as none, and a missing siteHash as null', () => {
    expect(parseTrackingUpdated({ salesOrderId: 279, orderStatusName: 'Ready' })).toEqual({
      orderId: 279,
      statusName: 'Ready',
      trackItemId: null,
      isAll: false,
      siteHash: null,
      reason: '',
    });
  });

  it('reads the reason of a cancellation, in any of its names', () => {
    expect(parseTrackingUpdated({ salesOrderId: 279, orderStatusName: 'Cancelled', cancelReason: ' Out of stock ' })?.reason).toBe(
      'Out of stock',
    );
    expect(parseTrackingUpdated({ salesOrderId: 279, orderStatusName: 'Cancelled', reason: 'Closed' })?.reason).toBe('Closed');
  });
});

describe('applyTrackingUpdate (in place, no refetch)', () => {
  it("keeps an accepted order completed through the kitchen's own steps (no completion event yet)", () => {
    const list = orders();
    expect(applyTrackingUpdate(list, update({ isAll: true, statusName: 'preparing' }))).toBe(true);
    applyTrackingUpdate(list, update({ isAll: false, trackItemId: 304 }));
    applyTrackingUpdate(list, update({ isAll: false, trackItemId: 385, statusName: 'Out for delivery' }));
    expect(list[0].status).toBe('Delivered');
    expect(list[0].items.map(item => item.status)).toEqual(['Delivered', 'Delivered']);
  });

  it('cancels one item of an accepted order, the rest staying completed', () => {
    const list = orders();
    applyTrackingUpdate(list, update({ isAll: false, trackItemId: 304, statusName: 'cancelled' }));
    expect(list[0].items.map(item => item.status)).toEqual(['Cancelled', 'Delivered']);
    expect(list[0].status).toBe('Delivered');
  });

  it('keeps the reason a cancellation gives', () => {
    const list = orders();
    applyTrackingUpdate(list, update({ statusName: 'cancelled', reason: 'Out of stock' }));
    expect(list[0]).toMatchObject({ status: 'Cancelled', reason: 'Out of stock' });
  });

  it('changes nothing for a name it does not know', () => {
    const list = orders();
    expect(applyTrackingUpdate(list, update({ statusName: 'lunch' }))).toBe(false);
    expect(list).toEqual(orders());
  });

  it('ignores the same id at another store', () => {
    const list = orders();
    expect(applyTrackingUpdate(list, update({ siteHash: 'other' }))).toBe(false);
    expect(list).toEqual(orders());
  });
});

describe('findTrackedOrder', () => {
  it('finds the order an update is about, by id and store', () => {
    const list = orders();
    expect(findTrackedOrder(list, update({}))).toBe(list[0]);
  });

  it('finds it by id alone when the update names no store (item updates after the accept)', () => {
    const list = orders();
    expect(findTrackedOrder(list, update({ siteHash: null, isAll: false }))).toBe(list[0]);
    expect(findTrackedOrder(list, update({ siteHash: null, orderId: 1 }))).toBeUndefined();
  });

  it('applies an update that names no store, by id alone', () => {
    const list = orders();
    expect(applyTrackingUpdate(list, update({ siteHash: null, statusName: 'cancelled' }))).toBe(true);
    expect(list[0].status).toBe('Cancelled');
  });

  it('finds nothing for another order or another store', () => {
    expect(findTrackedOrder(orders(), update({ orderId: 1 }))).toBeUndefined();
    expect(findTrackedOrder(orders(), update({ siteHash: 'other' }))).toBeUndefined();
    expect(findTrackedOrder(undefined, update({}))).toBeUndefined();
  });
});
