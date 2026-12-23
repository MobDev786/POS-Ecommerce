import { ORDERS_PAGE_SIZE, orderDiscount, sameOrderKey } from '../src/features/orders/customerOrder';
import { appendOrderPage, historyHasMore, loadsNextOnItsOwn, nearListEnd, nextOlderPage, withOlderOrders } from '../src/features/orders/orderPages';
import {
  mapSalesLogs,
  orderPageFromEnvelope,
  withBusinessTypes,
  ordersFromEnvelope,
  SALES_LOGS_OUTLET,
  salesLogsBody,
} from '../src/services/remote/mappers/salesLogs';
import { ORDER_232, ORDER_268, ORDER_279, track } from '../src/services/mock/salesLogsSample';
import i18n from '../src/i18n/setup';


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
    // A completed sale (6) whose items carry no kitchen tracking: Ready, as the web shows it.
    expect(order.status).toBe('Ready');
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

  it("shows a completed sale as Ready, whatever its items' kitchen tracking (as the web)", () => {
    const tracked = {
      ...ORDER_279,
      saleTrack: (ORDER_279.saleTrack as object[]).map((item, index) => ({ ...item, orderTrackingStatusID: index === 0 ? 3 : 1 })),
    };
    const order = mapSalesLogs({ tracks: [tracked] })[0];
    expect(order.status).toBe('Ready');
    expect(order.items.map(item => item.status)).toEqual(['Ready', 'Ready']);
  });

  it("takes how far a sale that is not completed is from its items' kitchen tracking", () => {
    const tracked = {
      ...ORDER_279,
      salesOrderStatusID: 3,
      saleTrack: (ORDER_279.saleTrack as object[]).map((item, index) => ({ ...item, orderTrackingStatusID: index === 0 ? 3 : 2 })),
    };
    const order = mapSalesLogs({ tracks: [tracked] })[0];
    expect(order.status).toBe('Preparing');
    expect(order.items.map(item => item.status)).toEqual(['Ready', 'Preparing']);
  });

  it('stops a served online order at Ready, as the web does (no completion event yet)', () => {
    const served = {
      ...ORDER_279,
      saleTrack: (ORDER_279.saleTrack as object[]).map(item => ({ ...item, orderTrackingStatusID: 4 })),
    };
    const order = mapSalesLogs({ tracks: [served] })[0];
    expect(order.status).toBe('Ready');
    expect(order.items.map(item => item.status)).toEqual(['Ready', 'Ready']);
  });

  it('follows an accepted table order through the kitchen, served at the end', () => {
    const open = mapSalesLogs({ tracks: [{ ...ORDER_279, salesOrderStatusID: 3, saleAttributes: ['Table 21'] }] })[0];
    expect(open).toMatchObject({ status: 'Preparing', table: 'Table 21' });
    const served = {
      ...ORDER_279,
      salesOrderStatusID: 3,
      saleAttributes: ['Table 21'],
      saleTrack: (ORDER_279.saleTrack as object[]).map(item => ({ ...item, orderTrackingStatusID: 4 })),
    };
    expect(mapSalesLogs({ tracks: [served] })[0].status).toBe('Delivered');
  });

  it('reads why a cancelled order was cancelled', () => {
    const order = mapSalesLogs({ tracks: [{ ...ORDER_279, salesOrderStatusID: 11, cancelReason: 'Out of stock' }] })[0];
    expect(order).toMatchObject({ status: 'Cancelled', reason: 'Out of stock' });
  });

  it('names the outlet and the payment method, as the web shows them', () => {
    const order = mapSalesLogs({ tracks: [{ ...ORDER_279, outletName: ' Swiggy Outlet ', paymentMethod: 'Card' }] })[0];
    expect(order).toMatchObject({ restaurant: 'Swiggy Outlet', payment: 'Card' });
    const bare = mapSalesLogs({ tracks: [ORDER_279] })[0];
    expect(bare.restaurant).toBeUndefined();
    expect(bare.payment).toBeUndefined();
  });

  it('shows the table, and no address, for a table order', () => {
    const order = mapSalesLogs({ tracks: [ORDER_268] })[0];
    expect(order.table).toBe('Table 9908');
    // The table as the restaurant's POS names it, not the QR code's id.
    expect(order.tableNumber).toBe('9908');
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

describe('paged sales logs', () => {
  const page = (orders: unknown[], extra: Record<string, unknown>) => ({
    msgCode: 'GENERAL_SUCCESS',
    data: { tracks: orders, ...extra },
  });

  it('asks for one page of the given size', () => {
    expect(salesLogsBody(3)).toEqual({ OutletID: SALES_LOGS_OUTLET, CurrentPageNo: 3, PageSize: ORDERS_PAGE_SIZE });
  });

  it('reads the orders and whether more pages follow', () => {
    const read = orderPageFromEnvelope(
      page([ORDER_279], { totalRecords: 25, currentPageNo: 2, pageSize: 10, totalPages: 3, hasMore: true }),
      2,
    );
    expect(read).toMatchObject({ page: 2, hasMore: true, totalRecords: 25 });
    expect(read.orders).toHaveLength(1);
  });

  it('reads an empty account as one empty last page', () => {
    expect(orderPageFromEnvelope({ msgCode: 'GENERAL_SUCCESS', data: null }, 1)).toEqual({
      orders: [],
      page: 1,
      hasMore: false,
      totalRecords: 0,
    });
  });

  it("gives each order its store's business type, where a store list named it", () => {
    const read = orderPageFromEnvelope(page([ORDER_279, ORDER_232], {}), 1);
    const [known] = read.orders;
    const typed = withBusinessTypes(read, siteHash => (siteHash === known.siteHash ? 13 : undefined));
    expect(typed.orders.find(order => order.key === known.key)?.businessTypeId).toBe(13);
    expect(typed.orders.filter(order => order.siteHash !== known.siteHash).every(order => order.businessTypeId === undefined)).toBe(true);
    expect(typed.page).toBe(read.page);
  });

  it('treats an answer without paging fields as the whole list', () => {
    expect(orderPageFromEnvelope(page([ORDER_279], {}), 1)).toMatchObject({ hasMore: false, totalRecords: 1 });
  });

  it('adds a later page to the older orders, without repeating one already shown', () => {
    const [first] = orderPageFromEnvelope(page([ORDER_279], {}), 1).orders;
    const second = { ...first, key: 'other#1', orderId: 1 };
    const pageTwo = { orders: [first], page: 2, hasMore: true, totalRecords: 30 };
    const pageThree = { orders: [first, second], page: 3, hasMore: false, totalRecords: 30 };
    expect(appendOrderPage(pageTwo, pageThree)).toEqual({ orders: [first, second], page: 3, hasMore: false, totalRecords: 30, added: 1 });
  });

  it('starts the older orders again from page 2', () => {
    const [first] = orderPageFromEnvelope(page([ORDER_279], {}), 1).orders;
    const old = { orders: [first], page: 4, hasMore: true, totalRecords: 50 };
    const restart = { orders: [], page: 2, hasMore: true, totalRecords: 50 };
    expect(appendOrderPage(old, restart)).toEqual({ ...restart, added: 0 });
  });

  it("trusts the server's hasMore: the first page's, then the latest older page's", () => {
    const first = (hasMore: boolean) => ({ orders: [], page: 1, hasMore, totalRecords: 19 });
    expect(historyHasMore(undefined, undefined)).toBe(false);
    expect(historyHasMore(first(true), undefined)).toBe(true);
    expect(historyHasMore(first(false), undefined)).toBe(false);
    expect(historyHasMore(first(true), { orders: [], page: 2, hasMore: false, totalRecords: 19 })).toBe(false);
    expect(historyHasMore(first(true), { orders: [], page: 2, hasMore: true, totalRecords: 40 })).toBe(true);
  });

  it('is near the end of the list within half a screen of it, as onEndReachedThreshold 0.5', () => {
    // 2000 tall, 800 showing: near from an offset of 800 (400 left below), not at 700.
    expect(nearListEnd(800, 800, 2000)).toBe(true);
    expect(nearListEnd(700, 800, 2000)).toBe(false);
    // Shorter than the screen: always at its end.
    expect(nearListEnd(0, 800, 600)).toBe(true);
  });

  it('loads the next page on its own only when a page added none (the list did not grow to scroll)', () => {
    expect(loadsNextOnItsOwn(undefined, true)).toBe(false);
    expect(loadsNextOnItsOwn(4, true)).toBe(false);
    expect(loadsNextOnItsOwn(0, true)).toBe(true);
    expect(loadsNextOnItsOwn(0, false)).toBe(false);
  });

  it('counts the orders a page added that were not already shown', () => {
    const a = { ...ORDER_279 } as never;
    const page2 = appendOrderPage(undefined, { orders: mapSalesLogs({ tracks: [a] }), page: 2, hasMore: true, totalRecords: 19 });
    expect(page2.added).toBe(1);
    const page3 = appendOrderPage(page2, { orders: mapSalesLogs({ tracks: [a] }), page: 3, hasMore: false, totalRecords: 19 });
    expect(page3.added).toBe(0);
  });

  it('asks for page 2 first, then the page after the last one loaded', () => {
    expect(nextOlderPage(undefined)).toBe(2);
    expect(nextOlderPage({ orders: [], page: 3, hasMore: true, totalRecords: 40 })).toBe(4);
  });

  it('lists the first page, then older orders not already on it', () => {
    const [first] = orderPageFromEnvelope(page([ORDER_279], {}), 1).orders;
    const second = { ...first, key: 'other#1', orderId: 1 };
    expect(withOlderOrders([first], undefined)).toEqual([first]);
    expect(withOlderOrders([first], { orders: [first, second], page: 2, hasMore: false, totalRecords: 11 })).toEqual([
      first,
      second,
    ]);
  });
});

describe('the table, in the app language', () => {
  afterEach(async () => {
    await i18n.changeLanguage('en');
  });

  it("names the POS's table with the dining-table word", async () => {
    await i18n.changeLanguage('de');
    expect(mapSalesLogs({ tracks: [ORDER_268] })[0]).toMatchObject({ table: 'Tisch 9908', tableNumber: '9908' });
  });
});
