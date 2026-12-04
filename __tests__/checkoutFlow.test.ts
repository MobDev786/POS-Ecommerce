import {
  checkoutCleared,
  checkoutFinished,
  checkoutReducer,
  checkoutStarted,
  deliverySaved,
  hubEventReceived,
  orderPlaced,
  paymentDone,
  selectCheckoutPromotions,
  statusDone,
  type CheckoutState,
} from '../src/features/checkout/checkoutSlice';
import { matchEvent, parseOrderAccepted } from '../src/features/checkout/hubEvents';
import { nextStep } from '../src/features/checkout/checkoutSteps';

const HASH = 'D5Fa Taz+sm^';
const HASH_NORMAL = 'D5Fa+Taz+sm^';

const started = () =>
  checkoutReducer(
    undefined,
    checkoutStarted({ merchantId: 'm' as never, lines: [], address: null, orders: [{ siteHash: HASH, outletId: 1 }] }),
  );
const placed = (state: CheckoutState, orderId = 456) =>
  checkoutReducer(
    state,
    orderPlaced({
      siteHash: HASH,
      salesOrderID: `${orderId}&&_y`,
      orderId,
      receiptCode: 'R',
      outletEnc: '1&&_o',
      total: 12.5,
    }),
  );
const event = (statusId: number, orderId = 456, siteHash: string | null = HASH_NORMAL) => ({
  orderId,
  statusId,
  siteHash,
});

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

  it('matches by id alone when the event has no siteHash', () => {
    expect(matchEvent(orders, event(6, 456, null))).toBe(0);
  });
});

describe('checkout progress', () => {
  it('places, saves delivery, then waits', () => {
    let state = started();
    expect(nextStep(state)).toBe('place');
    state = placed(state);
    expect(nextStep(state)).toBe('delivery');
    state = checkoutReducer(state, deliverySaved({ siteHash: HASH }));
    expect(nextStep(state)).toBe('wait');
  });

  it('pays, then posts status, once every order is accepted', () => {
    let state = checkoutReducer(placed(started()), deliverySaved({ siteHash: HASH }));
    state = checkoutReducer(state, hubEventReceived(event(6)));
    expect(nextStep(state)).toBe('pay');
    state = checkoutReducer(state, paymentDone({ siteHash: HASH }));
    expect(nextStep(state)).toBe('status');
    state = checkoutReducer(state, statusDone({ siteHash: HASH }));
    expect(nextStep(state)).toBe('done');
  });

  it('cancels a rejected order and never pays it', () => {
    let state = checkoutReducer(placed(started()), deliverySaved({ siteHash: HASH }));
    state = checkoutReducer(state, hubEventReceived(event(11)));
    expect(state.rejected).toBe(true);
    expect(nextStep(state)).toBe('cancel');
    state = checkoutReducer(state, statusDone({ siteHash: HASH }));
    expect(nextStep(state)).toBe('done');
  });

  it('holds an event that arrives before the order, and applies it once placed', () => {
    let state = checkoutReducer(started(), hubEventReceived(event(6)));
    expect(state.pendingEvents).toHaveLength(1);
    state = placed(state);
    expect(state.orders[0].statusId).toBe(6);
    expect(state.pendingEvents).toHaveLength(0);
  });

  it("ignores the echo of a status it already posted", () => {
    let state = checkoutReducer(placed(started()), deliverySaved({ siteHash: HASH }));
    state = checkoutReducer(state, hubEventReceived(event(6)));
    state = checkoutReducer(state, paymentDone({ siteHash: HASH }));
    state = checkoutReducer(state, statusDone({ siteHash: HASH }));
    state = checkoutReducer(state, hubEventReceived(event(11)));
    expect(state.orders[0].statusId).toBe(6);
    expect(state.pendingEvents).toHaveLength(0);
  });

  it('ignores an event for another order', () => {
    let state = checkoutReducer(placed(started()), deliverySaved({ siteHash: HASH }));
    state = checkoutReducer(state, hubEventReceived(event(6, 456, 'elsewhere')));
    expect(state.orders[0].statusId).toBeUndefined();
    expect(nextStep(state)).toBe('wait');
  });

  it('resumes at status after a restart with the payment already made', () => {
    const restored: CheckoutState = {
      ...checkoutReducer(placed(started()), deliverySaved({ siteHash: HASH })),
      phase: 'completing',
    };
    restored.orders = restored.orders.map(order => ({ ...order, statusId: undefined, paymentDone: true }));
    expect(nextStep(restored)).toBe('status');
  });

  it('ends idle with the outcome kept for the screens', () => {
    const state = checkoutReducer(placed(started()), checkoutFinished('rejected'));
    expect(state).toMatchObject({ phase: 'idle', orders: [], outcome: 'rejected' });
    expect(nextStep(state)).toBe('done');
    expect(checkoutReducer(state, checkoutCleared()).outcome).toBeUndefined();
  });

  it('is idle again once cleared', () => {
    const state = checkoutReducer(placed(started()), checkoutCleared());
    expect(state.phase).toBe('idle');
    expect(nextStep(state)).toBe('done');
  });
});

describe('checkout promotions', () => {
  const discounts = { k: { id: '1&&_a', name: 'Sep Offer', amount: 250, percentage: 50, names: ['Sep Offer'] } };

  it('keeps the discounts the order was validated with', () => {
    const state = checkoutReducer(
      undefined,
      checkoutStarted({ merchantId: 'm' as never, lines: [], address: null, orders: [], promotions: discounts }),
    );
    expect(selectCheckoutPromotions({ checkout: state })).toEqual(discounts);
  });

  it('reads a checkout saved before promotions as having none', () => {
    const saved = { ...started() } as CheckoutState & { promotions?: unknown };
    delete saved.promotions;
    expect(selectCheckoutPromotions({ checkout: saved })).toEqual({});
  });
});
