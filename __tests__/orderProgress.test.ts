import type { CustomerOrder } from '../src/features/orders/customerOrder';
import i18n from '../src/i18n/setup';
import {
  filterLabel,
  kitchenNotice,
  kitchenStatusLabel,
  matchesFilter,
  orderDetailView,
  orderSteps,
  placedOnLabel,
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

describe('orderDetailView', () => {
  it('shows the order once it is in the list', () => {
    expect(orderDetailView({ found: true, loaded: true })).toBe('order');
    expect(orderDetailView({ found: true, loaded: false })).toBe('order');
  });

  it('waits for the list instead of calling the order gone', () => {
    expect(orderDetailView({ found: false, loaded: false })).toBe('loading');
  });

  it('calls the order gone only when the loaded list lacks it', () => {
    expect(orderDetailView({ found: false, loaded: true })).toBe('missing');
  });
});

describe('in another language', () => {
  afterEach(async () => {
    await i18n.changeLanguage('en');
  });

  it('names the filters in English by default', () => {
    expect(filterLabel('All')).toBe('All');
    expect(filterLabel('Accepted')).toBe('Accepted');
  });

  it('follows the chosen language for labels and months', async () => {
    await i18n.changeLanguage('de');
    expect(filterLabel('All')).toBe('Alle');
    expect(statusLabel(12)).toBe('Warten auf das Restaurant');
    expect(placedOnLabel('2026-12-03T15:47:02')).toMatch(/^3 Dez.? 2026, 15:47$/);
    expect(orderSteps('waiting')[0].label).toBe('Bestellung gesendet');
  });
});

describe('kitchen statuses', () => {
  beforeAll(async () => {
    await i18n.changeLanguage('en');
  });

  it('names a kitchen status as the web does', () => {
    expect(kitchenStatusLabel('Out for delivery')).toBe('Out for delivery');
    expect(kitchenStatusLabel('Cancelled')).toBe('Cancelled');
  });

  it('tells the customer the order was confirmed when it starts preparing', () => {
    expect(kitchenNotice('Preparing')).toEqual({
      type: 'success',
      title: 'Order confirmed',
      message: 'The restaurant accepted your order and is preparing it.',
    });
  });

  it('gives the store reason when an order is cancelled', () => {
    expect(kitchenNotice('Cancelled', 'Out of stock')).toEqual({
      type: 'error',
      title: 'Order cancelled',
      message: 'Out of stock',
    });
    expect(kitchenNotice('Cancelled').message).toBe('The restaurant cancelled this order.');
  });
});
