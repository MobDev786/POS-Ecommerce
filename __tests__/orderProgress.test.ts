import {
  checkoutReducer,
  checkoutStarted,
  hubEventReceived,
  orderPlaced,
  paymentDone,
} from '../src/features/checkout/checkoutSlice';
import type { CustomerOrder } from '../src/features/orders/customerOrder';
import {
  matchesFilter,
  orderSteps,
  placedOnLabel,
  stageForCheckout,
  stageForStatusId,
  statusLabel,
  waitingCount,
  type ProgressStage,
} from '../src/features/orders/orderProgress';
import { SALES_LOGS_SAMPLE } from '../src/services/mock/salesLogsSample';
import { mapSalesLogs } from '../src/services/remote/mappers/salesLogs';

const order = (statusId: number) => ({ statusId }) as CustomerOrder;

describe('statusLabel', () => {
  it("labels each status, and prefers the hub's name", () => {
    expect(statusLabel(12)).toBe('Waiting for the restaurant');
    expect(statusLabel(6)).toBe('Accepted');
    expect(statusLabel(11)).toBe('Rejected');
    expect(statusLabel(3)).toBe('Order placed');
    expect(statusLabel(6, 'Ready')).toBe('Ready');
    expect(statusLabel(6, '')).toBe('Accepted');
  });
});

describe('matchesFilter', () => {
  it('filters by status', () => {
    const orders = [order(12), order(6), order(11), order(3)];
    const pick = (filter: Parameters<typeof matchesFilter>[1]) =>
      orders.filter(o => matchesFilter(o, filter)).map(o => o.statusId);
    expect(pick('All')).toEqual([12, 6, 11, 3]);
    expect(pick('Waiting')).toEqual([12]);
    expect(pick('Accepted')).toEqual([6]);
    expect(pick('Rejected')).toEqual([11]);
  });
});

describe('orderSteps', () => {
  const states = (stage: ProgressStage) => orderSteps(stage).map(step => step.state);

  it('fills the steps for each stage', () => {
    expect(states('sending')).toEqual(['current', 'todo', 'todo', 'todo']);
    expect(states('waiting')).toEqual(['done', 'current', 'todo', 'todo']);
    // Payment and preparation are on hold until the backend reports them.
    expect(states('accepted')).toEqual(['done', 'done', 'todo', 'todo']);
    expect(states('rejected')).toEqual(['done', 'rejected', 'todo', 'todo']);
    expect(states('placed')).toEqual(['done', 'todo', 'todo', 'todo']);
  });

  it('labels the steps as the web does', () => {
    expect(orderSteps('waiting').map(step => step.label)).toEqual([
      'Order sent',
      'Restaurant accepts',
      'Payment confirmed',
      'Being prepared',
    ]);
    expect(orderSteps('rejected')[1].label).toBe('Rejected');
  });
});

describe('stageForStatusId', () => {
  it('maps a status id to a stage', () => {
    expect(stageForStatusId(12)).toBe('waiting');
    expect(stageForStatusId(6)).toBe('accepted');
    expect(stageForStatusId(11)).toBe('rejected');
    expect(stageForStatusId(3)).toBe('placed');
  });
});

describe('stageForCheckout', () => {
  const HASH = 'h';
  const started = checkoutReducer(
    undefined,
    checkoutStarted({ merchantId: 'm' as never, lines: [], address: null, orders: [{ siteHash: HASH, outletId: 1 }] }),
  );
  const placed = checkoutReducer(
    started,
    orderPlaced({ siteHash: HASH, salesOrderID: '7&&_x', orderId: 7, receiptCode: 'R', outletEnc: '1&&_o', total: 1 }),
  );
  const event = (statusId: number) => hubEventReceived({ orderId: 7, statusId, siteHash: HASH });

  it("follows checkout's progress", () => {
    expect(stageForCheckout(started)).toBe('sending');
    expect(stageForCheckout(placed)).toBe('waiting');
    const accepted = checkoutReducer(placed, event(6));
    expect(stageForCheckout(accepted)).toBe('accepted');
    expect(stageForCheckout(checkoutReducer(accepted, paymentDone({ siteHash: HASH })))).toBe('accepted');
    expect(stageForCheckout(checkoutReducer(placed, event(11)))).toBe('rejected');
  });
});

describe('waitingCount', () => {
  it('counts only orders waiting for the restaurant', () => {
    expect(waitingCount(undefined)).toBe(0);
    expect(waitingCount(mapSalesLogs(SALES_LOGS_SAMPLE))).toBe(1);
  });
});

describe('placedOnLabel', () => {
  it("shows the backend's time as sent, without shifting it", () => {
    expect(placedOnLabel('2026-12-03T15:47:02')).toBe('3 Dec 2026, 15:47');
    expect(placedOnLabel('2026-01-09T07:05:00')).toBe('9 Jan 2026, 07:05');
  });

  it('returns the text unchanged when it is not a date', () => {
    expect(placedOnLabel('')).toBe('');
    expect(placedOnLabel('soon')).toBe('soon');
  });
});
