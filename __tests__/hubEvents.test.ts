import { matchEvent, parseOrderAccepted } from '../src/features/checkout/hubEvents';

const HASH = 'D5Fa Taz+sm^';
const HASH_NORMAL = 'D5Fa+Taz+sm^';
const event = (statusId: number, orderId = 456, siteHash: string | null = HASH_NORMAL) => ({ orderId, statusId, siteHash });

describe('parseOrderAccepted', () => {
  it('reads each spelling the web accepts', () => {
    expect(parseOrderAccepted({ salesOrderId: '456&&_x', statusId: 6, siteHash: 'a b' })).toEqual({
      orderId: 456,
      statusId: 6,
      siteHash: 'a+b',
    });
    expect(parseOrderAccepted({ SalesOrderID: 7, StatusID: '11', SiteHash: 'h' })).toEqual({
      orderId: 7,
      statusId: 11,
      siteHash: 'h',
    });
    expect(parseOrderAccepted({ orderId: 8, StatusId: 6 })).toEqual({ orderId: 8, statusId: 6, siteHash: null });
  });

  it('drops an event without a usable id or status', () => {
    expect(parseOrderAccepted({ statusId: 6 })).toBeNull();
    expect(parseOrderAccepted({ orderId: 5, statusId: 0 })).toBeNull();
    expect(parseOrderAccepted(null)).toBeNull();
  });
});

describe('matchEvent', () => {
  const orders = [{ siteHash: HASH, orderId: 456 }];

  it('matches by order id and siteHash, spaces read as +', () => {
    expect(matchEvent(orders, event(6))).toBe(0);
  });

  it('ignores another order, or the same id at another store', () => {
    expect(matchEvent(orders, event(6, 999))).toBe(-1);
    expect(matchEvent(orders, event(6, 456, 'other'))).toBe(-1);
  });

  it('ignores an event that names no store: an order id is only unique within one', () => {
    expect(matchEvent(orders, event(6, 456, null))).toBe(-1);
  });
});


describe('parseOrderAccepted for a transit order (the web transit flow)', () => {
  it('reads the transit id, the sale the POS created and its receipt', () => {
    expect(
      parseOrderAccepted({ transitOrderId: 24, salesOrderId: '57&&_g', statusId: 6, siteHash: 'a b', receiptCode: 'R-57' }),
    ).toEqual({ orderId: 57, transitOrderId: 24, salesOrderID: '57&&_g', statusId: 6, siteHash: 'a+b', receiptCode: 'R-57' });
  });

  it('reads PascalCase and an answer without a sale', () => {
    expect(parseOrderAccepted({ TransitOrderID: '24', StatusID: 11, SiteHash: 'h' })).toEqual({
      orderId: 0,
      transitOrderId: 24,
      salesOrderID: null,
      statusId: 11,
      siteHash: 'h',
      receiptCode: '',
    });
  });
});
