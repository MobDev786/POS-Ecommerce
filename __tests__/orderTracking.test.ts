import {
  applyTrackingEvent,
  deriveOrderStatus,
  orderStatusFromLog,
  saleStatusOf,
  shownStatus,
  statusFromName,
  tableTrackingHero,
  trackingHero,
  trackingStage,
  trackingStatusOf,
  type KitchenStatus,
} from '../src/features/orders/orderTracking';

describe('statusFromName (the hub sends a name)', () => {
  it.each([
    ['placed', 'Preparing'],
    ['Pending', 'Preparing'],
    ['PREPARING', 'Preparing'],
    ['processing', 'Preparing'],
    ['change', 'Preparing'],
    ['ready', 'Ready'],
    ['Packed', 'Ready'],
    ['dispatched', 'Out for delivery'],
    ['rider_assigned', 'Out for delivery'],
    ['on-the-way', 'Out for delivery'],
    ['on the road', 'Out for delivery'],
    ['Out for delivery', 'Out for delivery'],
    ['served', 'Delivered'],
    ['completed', 'Delivered'],
    ['delivered', 'Delivered'],
    ['cancel', 'Cancelled'],
    ['cancelled', 'Cancelled'],
    ['canceled', 'Cancelled'],
  ])('%s → %s', (name, status) => {
    expect(statusFromName(name)).toBe(status);
  });

  it('knows nothing of other names', () => {
    expect(statusFromName('lunch')).toBeNull();
    expect(statusFromName('')).toBeNull();
    expect(statusFromName(undefined)).toBeNull();
  });
});

describe('trackingStatusOf (an item in the sales log)', () => {
  it.each([
    [1, 'Preparing'],
    [2, 'Preparing'],
    [3, 'Ready'],
    [4, 'Delivered'],
    [5, 'Cancelled'],
    [6, 'Preparing'],
  ])('%s → %s', (id, status) => {
    expect(trackingStatusOf(id)).toBe(status);
  });

  it('reads an encoded id, and nothing from no id', () => {
    expect(trackingStatusOf('3&&_x')).toBe('Ready');
    expect(trackingStatusOf(null)).toBeNull();
    expect(trackingStatusOf(9)).toBeNull();
  });
});

describe('saleStatusOf (the sale in the sales log)', () => {
  it('groups the POS sale statuses as the web does', () => {
    const groups: Record<KitchenStatus, number[]> = {
      Preparing: [1, 2, 3, 4, 12],
      Ready: [5],
      'Out for delivery': [],
      Delivered: [6, 7, 8, 9, 10, 16],
      Cancelled: [11, 13, 14, 15],
    };
    for (const [status, ids] of Object.entries(groups)) {
      ids.forEach(id => expect(saleStatusOf(id)).toBe(status));
    }
    expect(saleStatusOf(99)).toBeNull();
  });
});

describe('deriveOrderStatus (the least advanced item that is not cancelled)', () => {
  const items = (...statuses: KitchenStatus[]) => statuses.map(status => ({ status }));

  it('is the slowest live item', () => {
    expect(deriveOrderStatus(items('Delivered', 'Ready', 'Out for delivery'))).toBe('Ready');
    expect(deriveOrderStatus(items('Ready', 'Preparing'))).toBe('Preparing');
  });

  it('leaves cancelled items out, and is Cancelled when all are', () => {
    expect(deriveOrderStatus(items('Cancelled', 'Ready'))).toBe('Ready');
    expect(deriveOrderStatus(items('Cancelled', 'Cancelled'))).toBe('Cancelled');
  });

  it('falls back without items', () => {
    expect(deriveOrderStatus([], 'Ready')).toBe('Ready');
    expect(deriveOrderStatus([])).toBe('Preparing');
  });
});

describe('orderStatusFromLog', () => {
  it('shows a completed sale (6) as Ready, whatever its items say (as the web)', () => {
    const result = orderStatusFromLog({
      saleStatusId: 6,
      items: [{ trackingStatusId: 1 }, { trackingStatusId: 2 }, { trackingStatusId: 4 }],
    });
    expect(result).toEqual({ status: 'Ready', items: ['Ready', 'Ready', 'Ready'] });
    expect(orderStatusFromLog({ saleStatusId: '6&&_guid', items: [{}] })).toEqual({ status: 'Ready', items: ['Ready'] });
  });

  it('keeps a completed sale\'s cancelled items, and is Cancelled when all are', () => {
    expect(orderStatusFromLog({ saleStatusId: 6, items: [{ trackingStatusId: 3 }, { trackingStatusId: 5 }] })).toEqual({
      status: 'Ready',
      items: ['Ready', 'Cancelled'],
    });
    expect(orderStatusFromLog({ saleStatusId: 6, items: [{ trackingStatusId: 5 }] }).status).toBe('Cancelled');
  });

  it('lets the items decide for a sale that is not completed', () => {
    expect(
      orderStatusFromLog({ saleStatusId: 3, items: [{ trackingStatusId: 3 }, { trackingStatusId: 2 }] }),
    ).toEqual({ status: 'Preparing', items: ['Ready', 'Preparing'] });
  });

  it('is final for a cancelled sale, whatever its items say', () => {
    expect(orderStatusFromLog({ saleStatusId: 11, items: [{ trackingStatusId: 3 }] })).toEqual({
      status: 'Cancelled',
      items: ['Cancelled'],
    });
  });

  it('reads the status name of an open sale, then its id', () => {
    expect(orderStatusFromLog({ saleStatusId: 12, statusName: 'Ready', items: [] }).status).toBe('Ready');
    expect(orderStatusFromLog({ saleStatusId: 12, items: [{}] }).status).toBe('Preparing');
  });
});

describe('applyTrackingEvent (a live update, in place)', () => {
  const order = () => ({
    status: 'Preparing' as KitchenStatus,
    reason: undefined as string | undefined,
    items: [
      { id: '101', trackingId: '9001', status: 'Preparing' as KitchenStatus },
      { id: '102', trackingId: '9002', status: 'Preparing' as KitchenStatus },
    ],
  });

  it('sets every item for a whole-order event', () => {
    const next = applyTrackingEvent(order(), { status: 'Ready', trackItemId: null, isAll: false, reason: '' });
    expect(next.status).toBe('Ready');
    expect(next.items.map(item => item.status)).toEqual(['Ready', 'Ready']);
  });

  it('moves one item and derives the order from its items', () => {
    const next = applyTrackingEvent(order(), { status: 'Ready', trackItemId: 9001, isAll: false, reason: '' });
    expect(next.items.map(item => item.status)).toEqual(['Ready', 'Preparing']);
    expect(next.status).toBe('Preparing');
    const both = applyTrackingEvent(next, { status: 'Ready', trackItemId: 102, isAll: false, reason: '' });
    expect(both.status).toBe('Ready');
  });

  it('keeps the reason of a cancellation', () => {
    const next = applyTrackingEvent(order(), { status: 'Cancelled', trackItemId: null, isAll: true, reason: 'Out of stock' });
    expect(next).toMatchObject({ status: 'Cancelled', reason: 'Out of stock' });
  });

  it('moves the order when the item is unknown', () => {
    const next = applyTrackingEvent(order(), { status: 'Ready', trackItemId: 777, isAll: false, reason: '' });
    expect(next.status).toBe('Ready');
    expect(next.items.map(item => item.status)).toEqual(['Preparing', 'Preparing']);
  });
});

describe('trackingStage (the live tracking screen)', () => {
  it('maps a status to its step', () => {
    expect(trackingStage('Preparing')).toBe('preparing');
    expect(trackingStage('Ready')).toBe('ready');
    expect(trackingStage('Out for delivery')).toBe('handedOver');
    expect(trackingStage('Delivered')).toBe('delivered');
    expect(trackingStage('Cancelled')).toBe('preparing');
  });
});

describe('trackingHero', () => {
  it('says where a preparing order is, as the web does', () => {
    expect(trackingHero('Preparing')).toEqual({
      stage: 'preparing',
      index: 0,
      progress: 18.75,
      badge: 'kitchen',
      title: 'cooking',
      desc: 'preparing',
    });
  });

  it('follows the order through packed, the rider and done', () => {
    expect(trackingHero('Ready')).toMatchObject({ stage: 'ready', index: 1, progress: 43.75, badge: 'ready', title: 'packed', desc: 'packed' });
    expect(trackingHero('Out for delivery')).toMatchObject({
      stage: 'handedOver',
      index: 2,
      progress: 68.75,
      badge: 'handoff',
      title: 'onWay',
      desc: 'onWay',
    });
    expect(trackingHero('Delivered')).toMatchObject({
      stage: 'delivered',
      index: 3,
      progress: 100,
      badge: 'complete',
      title: 'arrived',
      desc: 'delivered',
    });
  });
});

describe('shownStatus (until the backend says when a sale is completed)', () => {
  it.each<[KitchenStatus, KitchenStatus]>([
    ['Preparing', 'Preparing'],
    ['Ready', 'Ready'],
    ['Delivered', 'Delivered'],
    ['Cancelled', 'Cancelled'],
  ])('follows a table order through the kitchen: %s shows as %s (served is the end)', (status, shown) => {
    expect(shownStatus(status, true)).toBe(shown);
  });

  it.each<[KitchenStatus, KitchenStatus]>([
    ['Preparing', 'Preparing'],
    ['Ready', 'Ready'],
    ['Out for delivery', 'Out for delivery'],
    ['Delivered', 'Ready'],
    ['Cancelled', 'Cancelled'],
  ])('shows an online order that is %s as %s, never done (as the web)', (status, shown) => {
    expect(shownStatus(status, false)).toBe(shown);
  });

  it('leaves the kitchen status alone with the rule off', () => {
    expect(shownStatus('Delivered', false, false)).toBe('Delivered');
  });
});

describe('tableTrackingHero (a self checkout order: Placed, Preparing, Ready)', () => {
  it('is placed while the restaurant has not accepted it', () => {
    expect(tableTrackingHero('Preparing', true)).toEqual({ stage: 'placed', index: 0, progress: 25, done: false });
  });

  it('is in the kitchen once accepted', () => {
    expect(tableTrackingHero('Preparing')).toEqual({ stage: 'preparing', index: 1, progress: 58.33, done: false });
  });

  it('ends at Ready: served or sent out counts as ready, there is no rider', () => {
    for (const status of ['Ready', 'Out for delivery', 'Delivered'] as const) {
      expect(tableTrackingHero(status)).toEqual({ stage: 'ready', index: 2, progress: 100, done: true });
    }
  });
});
