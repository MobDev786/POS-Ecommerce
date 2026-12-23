import { ORDER_STATUS } from '../../constants/orderStatus';

/**
 * How far an order is in the kitchen, read exactly as the web's My orders
 * reads it (OrdersPage.jsx): from the hub's status names, the items' kitchen
 * tracking and the sale's POS status. Only rules here, all of them tested.
 */

export type KitchenStatus = 'Preparing' | 'Ready' | 'Out for delivery' | 'Delivered' | 'Cancelled';

/** The order statuses in their order, for filters and progress. */
export const KITCHEN_STATUSES: readonly KitchenStatus[] = ['Preparing', 'Ready', 'Out for delivery', 'Delivered', 'Cancelled'];

/** Names the hub sends (orderStatusName), lowercased, "_" and "-" as spaces. */
const STATUS_BY_NAME: Record<string, KitchenStatus> = {
  placed: 'Preparing',
  pending: 'Preparing',
  preparing: 'Preparing',
  processing: 'Preparing',
  change: 'Preparing',
  ready: 'Ready',
  packed: 'Ready',
  dispatched: 'Out for delivery',
  'rider assigned': 'Out for delivery',
  'on the way': 'Out for delivery',
  'on the road': 'Out for delivery',
  'out for delivery': 'Out for delivery',
  served: 'Delivered',
  completed: 'Delivered',
  delivered: 'Delivered',
  cancel: 'Cancelled',
  cancelled: 'Cancelled',
  canceled: 'Cancelled',
};

/** An item's kitchen tracking (OrderTrackingStatusID). */
const STATUS_BY_TRACKING_ID: Record<number, KitchenStatus> = {
  1: 'Preparing', // Placed (accepted by the store)
  2: 'Preparing',
  3: 'Ready',
  4: 'Delivered', // Served / handed over
  5: 'Cancelled',
  6: 'Preparing', // Changed
};

/** The sale's POS status (salesOrderStatusID). */
const STATUS_BY_SALE_ID: Record<number, KitchenStatus> = {
  [ORDER_STATUS.LayBy]: 'Preparing',
  [ORDER_STATUS.OnAccount]: 'Preparing',
  [ORDER_STATUS.Parked]: 'Preparing',
  [ORDER_STATUS.DeliveryUnfulfilled]: 'Preparing',
  [ORDER_STATUS.PickUpUnfulfilled]: 'Ready',
  [ORDER_STATUS.Completed]: 'Delivered',
  [ORDER_STATUS.LayByCompleted]: 'Delivered',
  [ORDER_STATUS.OnAccountCompleted]: 'Delivered',
  [ORDER_STATUS.DeliveryCompleted]: 'Delivered',
  [ORDER_STATUS.PickUpCompleted]: 'Delivered',
  [ORDER_STATUS.Voided]: 'Cancelled',
  [ORDER_STATUS.InProgress]: 'Preparing',
  [ORDER_STATUS.ReturnCompleted]: 'Cancelled',
  [ORDER_STATUS.ParkedReturn]: 'Cancelled',
  [ORDER_STATUS.ReturnInProgress]: 'Cancelled',
  [ORDER_STATUS.ExchangeCompleted]: 'Delivered',
};

const RANK: Record<KitchenStatus, number> = {
  Preparing: 0,
  Ready: 1,
  'Out for delivery': 2,
  Delivered: 3,
  Cancelled: 4,
};

const idOf = (value: unknown): number => parseInt(String(value ?? '').split('&&')[0], 10);

export function statusFromName(name: string | null | undefined): KitchenStatus | null {
  const key = String(name ?? '')
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .trim();
  return STATUS_BY_NAME[key] ?? null;
}

export const trackingStatusOf = (id: unknown): KitchenStatus | null => STATUS_BY_TRACKING_ID[idOf(id)] ?? null;

export const saleStatusOf = (id: unknown): KitchenStatus | null => STATUS_BY_SALE_ID[idOf(id)] ?? null;

/** The order's status: its least advanced item that is not cancelled; Cancelled when all are. */
export function deriveOrderStatus(items: readonly { status: KitchenStatus }[], fallback: KitchenStatus = 'Preparing'): KitchenStatus {
  if (items.length === 0) {
    return fallback;
  }
  const live = items.filter(item => item.status !== 'Cancelled');
  if (live.length === 0) {
    return 'Cancelled';
  }
  return live.reduce((slowest, item) => (RANK[item.status] < RANK[slowest] ? item.status : slowest), live[0].status);
}

/**
 * Until the backend tells the app that an online sale was delivered (no hub
 * event arrives for it today: seen live), an online order stops at Ready, as
 * the web's My orders does: served in store is not delivered to the
 * customer. A table order is followed as the kitchen moves it, and served
 * there is its end. A cancellation always shows. Turn off once delivery comes
 * over the hub, and the kitchen's status shows as it is.
 */
export const COMPLETE_ON_ACCEPT = true;

/** How an accepted order's status is shown, a table order's or an online one's: see COMPLETE_ON_ACCEPT. */
export function shownStatus(status: KitchenStatus, table: boolean, completeOnAccept: boolean = COMPLETE_ON_ACCEPT): KitchenStatus {
  if (!completeOnAccept || table || status === 'Cancelled') {
    return status;
  }
  return status === 'Delivered' ? 'Ready' : status;
}

export type LogStatusInput = {
  saleStatusId: unknown;
  statusName?: string;
  items: readonly { trackingStatusId?: unknown; statusName?: string }[];
};

/**
 * An order's status from the sales log, and each item's. A completed sale
 * (6) is Ready, as on the web; otherwise, when its items carry kitchen
 * tracking, they decide how far it is; a voided or refunded sale is final.
 */
export function orderStatusFromLog({ saleStatusId, statusName, items }: LogStatusInput): {
  status: KitchenStatus;
  items: KitchenStatus[];
} {
  // A completed sale (6) is Ready, as the web shows it, whatever the kitchen
  // tracking says; an item the kitchen cancelled stays cancelled.
  if (idOf(saleStatusId) === ORDER_STATUS.Completed) {
    const itemStatuses = items.map(item =>
      trackingStatusOf(item.trackingStatusId) === 'Cancelled' ? 'Cancelled' : ('Ready' as KitchenStatus),
    );
    const status = deriveOrderStatus(itemStatuses.map(itemStatus => ({ status: itemStatus })), 'Ready');
    return { status, items: itemStatuses };
  }
  const tracked = items.some(item => trackingStatusOf(item.trackingStatusId));
  const sale = saleStatusOf(saleStatusId);
  const completed = sale === 'Delivered';
  const saleStatus = completed && tracked ? null : sale;
  const final = saleStatus === 'Delivered' || saleStatus === 'Cancelled';
  const orderLevel: KitchenStatus = final
    ? saleStatus!
    : (completed && tracked ? null : statusFromName(statusName)) ?? saleStatus ?? 'Preparing';

  const itemStatuses = items.map(item =>
    final ? orderLevel : trackingStatusOf(item.trackingStatusId) ?? statusFromName(item.statusName) ?? orderLevel,
  );
  const status =
    orderLevel === 'Cancelled'
      ? 'Cancelled'
      : deriveOrderStatus(
          itemStatuses.map(itemStatus => ({ status: itemStatus })),
          orderLevel,
        );
  return { status, items: itemStatuses };
}

export type TrackingChange = {
  status: KitchenStatus;
  /** The item it is about; null for the whole order. */
  trackItemId: number | null;
  isAll: boolean;
  reason: string;
};

type Tracked = {
  status: KitchenStatus;
  reason?: string;
  items: readonly { id: string; trackingId?: string; status?: KitchenStatus }[];
};

/**
 * A live update applied to an order, as the web applies it: a whole-order
 * event moves every item; an item event moves that item and the order
 * follows its items. An item we don't know still moves the order.
 */
export function applyTrackingEvent<T extends Tracked>(order: T, change: TrackingChange): T {
  const reason = change.reason && change.status === 'Cancelled' ? { reason: change.reason } : {};
  if (change.isAll || change.trackItemId === null) {
    return {
      ...order,
      ...reason,
      status: change.status,
      items: order.items.map(item => ({ ...item, status: change.status })),
    };
  }
  const matches = (item: Tracked['items'][number]) =>
    (item.trackingId && idOf(item.trackingId) === change.trackItemId) || idOf(item.id) === change.trackItemId;
  if (!order.items.some(matches)) {
    return { ...order, status: change.status };
  }
  const items = order.items.map(item => (matches(item) ? { ...item, status: change.status } : item));
  const status = deriveOrderStatus(
    items.map(item => ({ status: item.status ?? order.status })),
    change.status,
  );
  return { ...order, ...reason, items, status };
}

export type TrackingStage = 'preparing' | 'ready' | 'handedOver' | 'delivered';

/** The live tracking screen's step for a status. */
export function trackingStage(status: KitchenStatus): TrackingStage {
  switch (status) {
    case 'Ready':
      return 'ready';
    case 'Out for delivery':
      return 'handedOver';
    case 'Delivered':
      return 'delivered';
    default:
      return 'preparing';
  }
}

export const TRACKING_STAGES: readonly TrackingStage[] = ['preparing', 'ready', 'handedOver', 'delivered'];

/** What the live order screen says of an order, in the web's tracking.* and headings.tracking.* keys. */
export type TrackingHero = {
  stage: TrackingStage;
  /** Which of Kitchen, Packed, Rider, Done (0-3). */
  index: number;
  /** How far round the gauge, 0-100: three quarters into the current stage, full once delivered. */
  progress: number;
  badge: 'kitchen' | 'ready' | 'handoff' | 'complete';
  title: 'cooking' | 'packed' | 'onWay' | 'arrived';
  desc: 'preparing' | 'packed' | 'onWay' | 'delivered';
};

const HERO: Record<TrackingStage, Pick<TrackingHero, 'badge' | 'title' | 'desc'>> = {
  preparing: { badge: 'kitchen', title: 'cooking', desc: 'preparing' },
  ready: { badge: 'ready', title: 'packed', desc: 'packed' },
  handedOver: { badge: 'handoff', title: 'onWay', desc: 'onWay' },
  delivered: { badge: 'complete', title: 'arrived', desc: 'delivered' },
};

export function trackingHero(status: KitchenStatus): TrackingHero {
  const stage = trackingStage(status);
  const index = TRACKING_STAGES.indexOf(stage);
  const progress = stage === 'delivered' ? 100 : ((index + 0.75) / TRACKING_STAGES.length) * 100;
  return { stage, index, progress, ...HERO[stage] };
}

/** The stages the live order draws as an animated scene rather than an icon. */
export type SceneStage = Extract<TrackingStage, 'preparing' | 'ready'>;

export const hasScene = (stage: TrackingStage): stage is SceneStage => stage === 'preparing' || stage === 'ready';

/**
 * A self checkout (table) order's stages on its live order, as the web
 * shows them: no packing and no rider, and Ready is the end.
 */
export type TableStage = 'placed' | 'preparing' | 'ready';
export const TABLE_STAGES: readonly TableStage[] = ['placed', 'preparing', 'ready'];

export type TableHero = {
  stage: TableStage;
  /** Which of Placed, Preparing, Ready (0-2). */
  index: number;
  /** How far round the gauge, 0-100: three quarters into the current stage, full once ready. */
  progress: number;
  /** Ready (or past it): every stage is done. */
  done: boolean;
};

/** Where a table order is: placed until the restaurant accepts it (waiting), then the kitchen's status. */
export function tableTrackingHero(status: KitchenStatus, waiting = false): TableHero {
  const stage: TableStage = waiting ? 'placed' : status === 'Preparing' ? 'preparing' : 'ready';
  const index = TABLE_STAGES.indexOf(stage);
  const done = stage === 'ready';
  const progress = done ? 100 : Math.round(((index + 0.75) / TABLE_STAGES.length) * 10000) / 100;
  return { stage, index, progress, done };
}
