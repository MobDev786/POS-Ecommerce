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
  it('moves the whole order and every item', () => {
    const list = orders();
    expect(applyTrackingUpdate(list, update({ isAll: true }))).toBe(true);
    expect(list[0].status).toBe('Ready');
    expect(list[0].items.map(item => item.status)).toEqual(['Ready', 'Ready']);
  });

  it('moves one item by its tracking id, and the order follows its items', () => {
    const list = orders();
    applyTrackingUpdate(list, update({ isAll: true, statusName: 'preparing' }));
    applyTrackingUpdate(list, update({ isAll: false, trackItemId: 304 }));
    expect(list[0].items.map(item => item.status)).toEqual(['Ready', 'Preparing']);
    expect(list[0].status).toBe('Preparing');
  });

  it('stops a served online order at Ready, as the web does (no completion event yet)', () => {
    const list = orders();
    applyTrackingUpdate(list, update({ isAll: true, statusName: 'Served' }));
    expect(list[0].status).toBe('Ready');
    expect(list[0].items.map(item => item.status)).toEqual(['Ready', 'Ready']);
  });

  it('follows a table order through the kitchen, served at the table at the end', () => {
    const list = orders().map(order => ({ ...order, table: 'Table 21' }));
    applyTrackingUpdate(list, update({ isAll: true, statusName: 'preparing' }));
    expect(list[0].status).toBe('Preparing');
    applyTrackingUpdate(list, update({ isAll: true, statusName: 'ready' }));
    expect(list[0].status).toBe('Ready');
    applyTrackingUpdate(list, update({ isAll: true, statusName: 'Served' }));
    expect(list[0].status).toBe('Delivered');
  });

  it('falls back to the item id', () => {
    const list = orders();
    applyTrackingUpdate(list, update({ isAll: true, statusName: 'preparing' }));
    applyTrackingUpdate(list, update({ isAll: false, trackItemId: 385 }));
    expect(list[0].items.map(item => item.status)).toEqual(['Preparing', 'Ready']);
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
    expect(applyTrackingUpdate(list, update({ siteHash: null, statusName: 'Out for delivery' }))).toBe(true);
    expect(list[0].status).toBe('Out for delivery');
  });

  it('finds nothing for another order or another store', () => {
    expect(findTrackedOrder(orders(), update({ orderId: 1 }))).toBeUndefined();
    expect(findTrackedOrder(orders(), update({ siteHash: 'other' }))).toBeUndefined();
    expect(findTrackedOrder(undefined, update({}))).toBeUndefined();
  });
});
