import type { CustomerOrder } from '../src/features/orders/customerOrder';
import i18n from '../src/i18n/setup';
import type { KitchenStatus } from '../src/features/orders/orderTracking';
import {
  filterCounts,
  filterLabel,
  isActiveOrder,
  kitchenSteps,
  kitchenTone,
  liveOrderCount,
  miniProgressStep,
  miniProgressStages,
  kitchenNotice,
  kitchenStatusLabel,
  matchesFilter,
  orderDetailView,
  orderSteps,
  placedOnLabel,
  stageForStatusId,
  statusLabel,
  type ProgressStage,
} from '../src/features/orders/orderProgress';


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

const kitchen = (status: KitchenStatus, extra: Partial<CustomerOrder> = {}) =>
  ({ status, statusId: 6, ...extra }) as CustomerOrder;

describe('matchesFilter', () => {
  const orders = [
    kitchen('Preparing'),
    kitchen('Ready'),
    kitchen('Out for delivery'),
    kitchen('Delivered'),
    kitchen('Cancelled'),
  ];
  const pick = (filter: Parameters<typeof matchesFilter>[1]) =>
    orders.filter(o => matchesFilter(o, filter)).map(o => o.status);

  it('filters by kitchen status, as the web does', () => {
    expect(pick('All')).toHaveLength(5);
    expect(pick('Preparing')).toEqual(['Preparing']);
    expect(pick('Ready')).toEqual(['Ready']);
    expect(pick('Out for delivery')).toEqual(['Out for delivery']);
    expect(pick('Delivered')).toEqual(['Delivered']);
    expect(pick('Cancelled')).toEqual(['Cancelled']);
  });

  it('keeps an order still waiting for the restaurant under All only', () => {
    const waiting = kitchen('Preparing', { waiting: true, statusId: 12 });
    expect(matchesFilter(waiting, 'All')).toBe(true);
    expect(matchesFilter(waiting, 'Preparing')).toBe(false);
  });
});

describe('filterCounts', () => {
  it('counts each chip', () => {
    const counts = filterCounts([
      kitchen('Preparing'),
      kitchen('Preparing', { waiting: true }),
      kitchen('Ready'),
      kitchen('Cancelled'),
    ]);
    expect(counts).toEqual({
      All: 4,
      Preparing: 1,
      Ready: 1,
      'Out for delivery': 0,
      Delivered: 0,
      Cancelled: 1,
    });
  });

  it("shows the server's totalRecords beside All, as the web does, never fewer than the orders shown", () => {
    const orders = [kitchen('Ready'), kitchen('Ready')];
    expect(filterCounts(orders, 19)).toMatchObject({ All: 19, Ready: 2 });
    expect(filterCounts(orders, 1).All).toBe(2);
    expect(filterCounts(orders).All).toBe(2);
  });
});

describe('isActiveOrder', () => {
  it('is live while the kitchen still has it', () => {
    expect(isActiveOrder(kitchen('Preparing'))).toBe(true);
    expect(isActiveOrder(kitchen('Ready'))).toBe(true);
    expect(isActiveOrder(kitchen('Out for delivery'))).toBe(true);
    expect(isActiveOrder(kitchen('Delivered'))).toBe(false);
    expect(isActiveOrder(kitchen('Cancelled'))).toBe(false);
  });

  it('is not tracked while the restaurant has not answered', () => {
    expect(isActiveOrder(kitchen('Preparing', { waiting: true }))).toBe(false);
  });
});

describe('miniProgressStages', () => {
  it('ends a delivery at Out for delivery', () => {
    expect(miniProgressStages(kitchen('Preparing'))).toEqual(['Placed', 'Preparing', 'Ready', 'Out for delivery']);
  });

  it('ends a self checkout (table) order at Ready', () => {
    expect(miniProgressStages(kitchen('Preparing', { table: 'Table 21' }))).toEqual(['Placed', 'Preparing', 'Ready']);
  });
});

describe('miniProgressStep', () => {
  it('marks how far along Placed, Preparing, Ready, Out for delivery the order is', () => {
    expect(miniProgressStep(kitchen('Preparing', { waiting: true }))).toBe(0);
    expect(miniProgressStep(kitchen('Preparing'))).toBe(1);
    expect(miniProgressStep(kitchen('Ready'))).toBe(2);
    expect(miniProgressStep(kitchen('Out for delivery'))).toBe(3);
  });

  it('shows no progress once the order is over', () => {
    expect(miniProgressStep(kitchen('Delivered'))).toBeNull();
    expect(miniProgressStep(kitchen('Cancelled'))).toBeNull();
  });

  it('marks a self checkout order through Placed, Preparing, Ready, all done once ready (as the web)', () => {
    const table = { table: 'Table 21' };
    expect(miniProgressStep(kitchen('Preparing', { ...table, waiting: true }))).toBe(0);
    expect(miniProgressStep(kitchen('Preparing', table))).toBe(1);
    expect(miniProgressStep(kitchen('Ready', table))).toBe(3);
    expect(miniProgressStep(kitchen('Delivered', table))).toBe(3);
    expect(miniProgressStep(kitchen('Cancelled', table))).toBeNull();
  });
});

describe('kitchenSteps', () => {
  const states = (order: CustomerOrder) => kitchenSteps(order).map(step => step.state);

  it('labels the five steps as the web does', () => {
    expect(kitchenSteps(kitchen('Preparing')).map(step => step.label)).toEqual([
      'Placed',
      'Preparing',
      'Ready',
      'Out for delivery',
      'Delivered',
    ]);
  });

  it('tracks a self checkout (table) order Placed, Preparing, Ready, all ticked once Ready', () => {
    const table = (status: KitchenStatus) => kitchenSteps(kitchen(status, { table: 'Table 21' }));
    expect(table('Ready').map(step => step.label)).toEqual(['Placed', 'Preparing', 'Ready']);
    expect(table('Preparing').map(step => step.state)).toEqual(['done', 'current', 'todo']);
    expect(table('Ready').map(step => step.state)).toEqual(['done', 'done', 'done']);
    expect(table('Delivered').map(step => step.state)).toEqual(['done', 'done', 'done']);
    expect(table('Cancelled').map(step => step.state)).toEqual(['done', 'rejected', 'todo']);
  });

  it('fills the steps for each status', () => {
    expect(states(kitchen('Preparing', { waiting: true }))).toEqual(['done', 'todo', 'todo', 'todo', 'todo']);
    expect(states(kitchen('Preparing'))).toEqual(['done', 'current', 'todo', 'todo', 'todo']);
    expect(states(kitchen('Ready'))).toEqual(['done', 'done', 'current', 'todo', 'todo']);
    expect(states(kitchen('Out for delivery'))).toEqual(['done', 'done', 'done', 'current', 'todo']);
    expect(states(kitchen('Delivered'))).toEqual(['done', 'done', 'done', 'done', 'done']);
  });

  it('crosses out the step after Placed when the store cancels', () => {
    const steps = kitchenSteps(kitchen('Cancelled'));
    expect(steps.map(step => step.state)).toEqual(['done', 'rejected', 'todo', 'todo', 'todo']);
    expect(steps[1].label).toBe('Cancelled');
  });
});

describe('kitchenTone', () => {
  it('colours each status', () => {
    expect(kitchenTone('Preparing')).toBe('info');
    expect(kitchenTone('Ready')).toBe('accent');
    expect(kitchenTone('Out for delivery')).toBe('solid');
    expect(kitchenTone('Delivered')).toBe('success');
    expect(kitchenTone('Cancelled')).toBe('danger');
  });
});

describe('orderSteps', () => {
  const states = (stage: ProgressStage) => orderSteps(stage).map(step => step.state);

  it('fills the steps for each stage', () => {
    expect(states('sending')).toEqual(['current', 'todo', 'todo', 'todo']);
    expect(states('waiting')).toEqual(['done', 'current', 'todo', 'todo']);
    // Accepted: the payment is being confirmed, as the web's "completing".
    expect(states('accepted')).toEqual(['done', 'done', 'current', 'todo']);
    // Confirmed: every step ticked, as the web's "completed".
    expect(states('confirmed')).toEqual(['done', 'done', 'done', 'done']);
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

  it("says the store accepts a shop's order", () => {
    expect(orderSteps('waiting', 'retail')[1].label).toBe('Store accepts');
    expect(orderSteps('rejected', 'retail')[1].label).toBe('Rejected');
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

describe('liveOrderCount', () => {
  it('counts orders waiting for the restaurant or still in the kitchen', () => {
    expect(liveOrderCount(undefined)).toBe(0);
    expect(
      liveOrderCount([
        kitchen('Preparing', { waiting: true }),
        kitchen('Ready'),
        kitchen('Delivered'),
        kitchen('Cancelled'),
      ]),
    ).toBe(2);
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

  it('keeps waiting while the list is reloaded for an order it lacks (just accepted)', () => {
    expect(orderDetailView({ found: false, loaded: true, searching: true })).toBe('loading');
    expect(orderDetailView({ found: false, loaded: true, searching: false })).toBe('missing');
  });
});

describe('in another language', () => {
  afterEach(async () => {
    await i18n.changeLanguage('en');
  });

  it('names the filters in English by default', () => {
    expect(filterLabel('All')).toBe('All');
    expect(filterLabel('Out for delivery')).toBe('Out for delivery');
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

  it("words a shop's order for a shop", () => {
    expect(kitchenNotice('Preparing', undefined, 'retail').message).toBe('The store accepted your order and is getting it ready.');
    expect(kitchenNotice('Delivered', undefined, 'retail').message).toBe('Enjoy your order!');
    expect(kitchenNotice('Cancelled', undefined, 'retail').message).toBe('The store cancelled this order.');
    expect(kitchenNotice('Cancelled', 'Out of stock', 'retail').message).toBe('Out of stock');
    expect(kitchenNotice('Ready', undefined, 'retail').message).toBe('Your order is ready.');
  });
});
