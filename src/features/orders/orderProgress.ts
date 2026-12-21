import { STATUS_ACCEPTED, STATUS_REJECTED } from '../checkout/hubEvents';
import type { CustomerOrder } from './customerOrder';
import type { KitchenStatus } from './orderTracking';
import i18n, { t } from '../../i18n/setup';
import { CHECKOUT } from '../ordersInProgress/copy';
import type { IconName } from '../../components/ui/Icon';

/**
 * Where an order stands, in the web's terms: placed, waiting for the
 * restaurant, then accepted (and paid, which follows acceptance at once) or
 * rejected. Nothing comes after that until tracking APIs exist.
 */

/** The map and rider screen waits for the backend's tracking APIs. */
export const ORDER_TRACKING_ENABLED = false;

/** A new sale, waiting for the restaurant. */
export const STATUS_WAITING = 12;

export function statusLabel(statusId: number, statusName?: string): string {
  if (statusName?.trim()) {
    return statusName.trim();
  }
  switch (statusId) {
    case STATUS_WAITING:
      return t('inProgress.stage.pending');
    case STATUS_ACCEPTED:
      return t('checkout.scenario.completing.badge');
    case STATUS_REJECTED:
      return t('app.orders.rejected');
    default:
      return t('checkout.toast.placedTitle');
  }
}

const KITCHEN_KEY: Record<KitchenStatus, string> = {
  Preparing: 'preparing',
  Ready: 'ready',
  'Out for delivery': 'outForDelivery',
  Delivered: 'delivered',
  Cancelled: 'cancelled',
};

/** A kitchen status in the current language ("Ready"), the web's orders.status texts. */
export const kitchenStatusLabel = (status: KitchenStatus): string => t(`orders.status.${KITCHEN_KEY[status]}`);

const NOTICE_KEY: Record<KitchenStatus, string> = {
  Preparing: 'confirmed',
  Ready: 'ready',
  'Out for delivery': 'onTheWay',
  Delivered: 'delivered',
  Cancelled: 'cancelled',
};

/** What the customer is told when an order moves on, as the web's notices. */
export function kitchenNotice(status: KitchenStatus, reason?: string): { type: 'success' | 'error'; title: string; message: string } {
  const key = NOTICE_KEY[status];
  return {
    type: status === 'Cancelled' ? 'error' : 'success',
    title: t(`orders.notice.${key}Title`),
    message: status === 'Cancelled' && reason ? reason : t(`orders.notice.${key}`),
  };
}

export type OrdersFilter = 'All' | 'Waiting' | 'Accepted' | 'Rejected';

export const ORDERS_FILTERS: readonly OrdersFilter[] = ['All', 'Waiting', 'Accepted', 'Rejected'];

const FILTER_STATUS: Record<Exclude<OrdersFilter, 'All'>, number> = {
  Waiting: STATUS_WAITING,
  Accepted: STATUS_ACCEPTED,
  Rejected: STATUS_REJECTED,
};

/** A filter's name in the current language; the ids stay English. */
export function filterLabel(filter: OrdersFilter): string {
  switch (filter) {
    case 'All':
      return t('orders.status.all');
    case 'Waiting':
      return t('app.orders.waiting');
    case 'Accepted':
      return t('checkout.scenario.completing.badge');
    case 'Rejected':
      return t('app.orders.rejected');
  }
}

export const matchesFilter = (order: CustomerOrder, filter: OrdersFilter): boolean =>
  filter === 'All' || order.statusId === FILTER_STATUS[filter];

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** A month's short name in the current language; English where Intl can't say. */
function monthName(index: number): string {
  try {
    return new Intl.DateTimeFormat(i18n.language, { month: 'short', timeZone: 'UTC' }).format(
      new Date(Date.UTC(2000, index, 1)),
    );
  } catch {
    return MONTHS[index];
  }
}

/**
 * "2026-12-03T15:47:02" -> "3 Dec 2026, 15:47". The backend's time carries no
 * zone, so it is shown as sent rather than shifted by the phone's.
 */
export function placedOnLabel(placedAt: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(placedAt);
  if (!match) {
    return placedAt;
  }
  const [, year, month, day, hours, minutes] = match;
  return `${Number(day)} ${monthName(Number(month) - 1)} ${year}, ${hours}:${minutes}`;
}

/** How many orders are still waiting for the restaurant. */
export const waitingCount = (orders: readonly CustomerOrder[] | undefined): number =>
  (orders ?? []).filter(order => order.statusId === STATUS_WAITING).length;

export type ProgressStage = 'sending' | 'waiting' | 'accepted' | 'rejected' | 'placed';
export type StepState = 'done' | 'current' | 'rejected' | 'todo';
/** One step of a tracked flow: an order, a reservation, whatever comes next. */
export type ProgressStep = {
  key: string;
  label: string;
  state: StepState;
  /** Drawn while the step is current or still ahead; done and rejected draw a tick or a cross. */
  icon: IconName;
};

const STEP_STATES: Record<ProgressStage, [StepState, StepState, StepState, StepState]> = {
  sending: ['current', 'todo', 'todo', 'todo'],
  waiting: ['done', 'current', 'todo', 'todo'],
  // Payment and preparation are on hold until the backend reports them.
  accepted: ['done', 'done', 'todo', 'todo'],
  rejected: ['done', 'rejected', 'todo', 'todo'],
  placed: ['done', 'todo', 'todo', 'todo'],
};

export function orderSteps(stage: ProgressStage): ProgressStep[] {
  const [sent, accept, payment, prepare] = STEP_STATES[stage];
  return [
    { key: 'sent', label: CHECKOUT.flow.sent, state: sent, icon: 'check' },
    {
      key: 'accept',
      label: accept === 'rejected' ? t('app.orders.rejected') : CHECKOUT.flow.accepted,
      state: accept,
      icon: 'store',
    },
    { key: 'payment', label: CHECKOUT.flow.paid, state: payment, icon: 'card' },
    { key: 'prepare', label: CHECKOUT.flow.preparing, state: prepare, icon: 'bag' },
  ];
}

export function stageForStatusId(statusId: number): ProgressStage {
  switch (statusId) {
    case STATUS_WAITING:
      return 'waiting';
    case STATUS_ACCEPTED:
      return 'accepted';
    case STATUS_REJECTED:
      return 'rejected';
    default:
      return 'placed';
  }
}

/**
 * What one order's screen shows: the order once the list has it; a wait while
 * the list is still loading (it can be opened from Home before My orders has
 * loaded); gone only when the loaded list lacks it.
 */
export function orderDetailView({ found, loaded }: { found: boolean; loaded: boolean }): 'order' | 'loading' | 'missing' {
  if (found) {
    return 'order';
  }
  return loaded ? 'missing' : 'loading';
}
