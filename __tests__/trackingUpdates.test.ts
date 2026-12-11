import { ORDER_279 } from '../src/services/mock/salesLogsSample';
import { mapSalesLogs } from '../src/services/remote/mappers/salesLogs';
import { applyTrackingUpdate, changesWholeOrder, parseTrackingUpdated, type TrackingUpdate } from '../src/features/orders/trackingUpdates';

const HASH = 'ya4qiSVBBQo+KIObs6LsQrYzNtCiwk2N';
const orders = () => mapSalesLogs({ tracks: [ORDER_279] });
const update = (over: Partial<TrackingUpdate>): TrackingUpdate => ({
  orderId: 279,
  statusName: 'Ready',
  trackItemId: null,
  isAll: true,
  siteHash: HASH,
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
    });
  });
});

describe('applyTrackingUpdate', () => {
  it('sets the order status when isAll', () => {
    const list = orders();
    applyTrackingUpdate(list, update({ isAll: true }));
    expect(list[0].statusName).toBe('Ready');
    expect(list[0].items.every(item => item.statusName === undefined)).toBe(true);
  });

  it("sets one item's status by its tracking id", () => {
    const list = orders();
    applyTrackingUpdate(list, update({ isAll: false, trackItemId: 304 }));
    expect(list[0].items.map(item => item.statusName)).toEqual(['Ready', undefined]);
    expect(list[0].statusName).toBeUndefined();
  });

  it('falls back to the item id', () => {
    const list = orders();
    applyTrackingUpdate(list, update({ isAll: false, trackItemId: 385 }));
    expect(list[0].items.map(item => item.statusName)).toEqual([undefined, 'Ready']);
  });

  it('leaves the order alone for an unknown item', () => {
    const list = orders();
    applyTrackingUpdate(list, update({ isAll: false, trackItemId: 999 }));
    expect(list).toEqual(orders());
  });

  it('ignores the same id at another store', () => {
    const list = orders();
    applyTrackingUpdate(list, update({ siteHash: 'other' }));
    expect(list).toEqual(orders());
  });

  it('matches on the id alone when the event has no siteHash', () => {
    const list = orders();
    applyTrackingUpdate(list, update({ siteHash: null }));
    expect(list[0].statusName).toBe('Ready');
  });
});

describe('changesWholeOrder', () => {
  it('is true when the update names the whole order, so its status id is fetched again', () => {
    expect(changesWholeOrder(update({ isAll: true, trackItemId: 5 }))).toBe(true);
    expect(changesWholeOrder(update({ isAll: false, trackItemId: null }))).toBe(true);
    expect(changesWholeOrder(update({ isAll: false, trackItemId: 5 }))).toBe(false);
  });
});
