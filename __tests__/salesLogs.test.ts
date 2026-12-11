import { orderDiscount, sameOrderKey } from '../src/features/orders/customerOrder';
import { mapSalesLogs, ordersFromEnvelope } from '../src/services/remote/mappers/salesLogs';
import { ORDER_232, ORDER_268, ORDER_279, track } from '../src/services/mock/salesLogsSample';


describe('mapSalesLogs', () => {
  it('maps an order with its items, discount and total', () => {
    const order = mapSalesLogs({ tracks: [ORDER_279] })[0];
    expect(order).toMatchObject({
      orderId: 279,
      receiptCode: '235',
      statusId: 6,
      address: 'Malta',
      deliveryFee: 0,
      total: 1645 - 823 + 545 - 273,
    });
    expect(order.statusName).toBeUndefined();
    expect(order.table).toBeUndefined();
    expect(order.items).toHaveLength(2);
    expect(order.items[0]).toMatchObject({
      id: '384&&_ca21-cd94-4410-86b4-af4cc677615a',
      name: 'Quattro Stagioni Pizza',
      quantity: 1,
      price: 1645,
      discount: 823,
      promotionName: 'Sep Offer',
      trackingId: '304&&_8a4c-cbeb-4611-9e1e-7840593eade1',
    });
  });

  it('shows the table, and no address, for a table order', () => {
    const order = mapSalesLogs({ tracks: [ORDER_268] })[0];
    expect(order.table).toBe('Table 9908');
    expect(order.address).toBeUndefined();
    expect(order.items[0].trackingId).toBeUndefined();
    expect(order.items[0].promotionName).toBeUndefined();
    expect(order.items[0].note).toBeUndefined();
  });

  it('joins only the address parts that are there', () => {
    expect(mapSalesLogs({ tracks: [ORDER_232] })[0].address).toBe('Steel town, Fowler Lines, Karachi');
    expect(mapSalesLogs({ tracks: [track({})] })[0].address).toBeUndefined();
    expect(mapSalesLogs({ tracks: [ORDER_232] })[0].items[0].note).toBe('No ketchup');
  });

  it('sorts newest first', () => {
    expect(mapSalesLogs({ tracks: [ORDER_232, ORDER_279, ORDER_268] }).map(o => o.orderId)).toEqual([
      268, 279, 232,
    ]);
  });

  it('returns an empty list for no data', () => {
    expect(mapSalesLogs(null)).toEqual([]);
    expect(mapSalesLogs({ tracks: [] })).toEqual([]);
    expect(mapSalesLogs({})).toEqual([]);
  });

  it('key joins siteHash and order id', () => {
    expect(mapSalesLogs({ tracks: [ORDER_279] })[0].key).toBe('ya4qiSVBBQo+KIObs6LsQrYzNtCiwk2N#279');
  });
});

describe('ordersFromEnvelope', () => {
  it('reads no data under any success code as no orders', () => {
    for (const msgCode of [undefined, 'GENERAL_SUCCESS', 'SUCCESS', 'LOGIN_DONE']) {
      expect(ordersFromEnvelope({ msgCode, data: null })).toEqual([]);
      expect(ordersFromEnvelope({ msgCode, data: { tracks: [] } })).toEqual([]);
    }
  });

  it('maps the orders it carries', () => {
    expect(ordersFromEnvelope({ msgCode: 'GENERAL_SUCCESS', data: { tracks: [ORDER_279] } })).toHaveLength(1);
  });

  it('still fails on a failure code, with its message', () => {
    expect(() => ordersFromEnvelope({ msgCode: 'GENERAL_ERROR', msgDescription: 'Down', data: null })).toThrow('Down');
  });
});

describe('orderDiscount', () => {
  it('sums the discounts of all items', () => {
    expect(orderDiscount(mapSalesLogs({ tracks: [ORDER_279] })[0])).toBe(823 + 273);
  });

  it('is 0 when no item is discounted', () => {
    const order = mapSalesLogs({ tracks: [ORDER_279] })[0];
    expect(orderDiscount({ ...order, items: order.items.map(item => ({ ...item, discount: 0 })) })).toBe(0);
  });
});

describe('sameOrderKey', () => {
  it('matches the same order however the store hash spells its plus signs', () => {
    expect(sameOrderKey('ya4q+KIO#255', 'ya4q KIO#255')).toBe(true);
    expect(sameOrderKey('ya4q+KIO#255', 'ya4q+KIO#255')).toBe(true);
  });

  it('tells different orders apart', () => {
    expect(sameOrderKey('ya4q+KIO#255', 'ya4q+KIO#256')).toBe(false);
    expect(sameOrderKey('ya4q+KIO#255', 'other#255')).toBe(false);
  });
});
