import { STATUS_ACCEPTED, STATUS_REJECTED } from '../checkout/hubEvents';
import type { CustomerOrder } from './customerOrder';
import type { KitchenStatus } from './orderTracking';
import i18n, { t } from '../../i18n/setup';
import { CHECKOUT, storeCopy } from '../ordersInProgress/copy';
import { orderText, type OrderFlow } from './orderFlow';
import type { IconName } from '../../components/ui/Icon';
import type { BadgeTone } from '../../components/ui/Badge';
import { ORDER_STATUS } from '../../constants/orderStatus';

/**
 * Where an order stands, in the web's terms: placed, waiting for the
 * restaurant, then accepted (and paid, which follows acceptance at once) or
 * rejected. Nothing comes after that until tracking APIs exist.
 */

/** A new sale, waiting for the restaurant: In Progress. */
export const STATUS_WAITING = ORDER_STATUS.InProgress;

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

/** What the customer is told when an order moves on, as the web's notices, worded for the store (orderFlow). */
export function kitchenNotice(
  status: KitchenStatus,
  reason?: string,
  flow: OrderFlow = 'food',
): { type: 'success' | 'error'; title: string; message: string } {
  const key = NOTICE_KEY[status];
  return {
    type: status === 'Cancelled' ? 'error' : 'success',
    title: t(`orders.notice.${key}Title`),
    message: status === 'Cancelled' && reason ? reason : orderText(`orders.notice.${key}`, flow),
  };
}

/** My orders' chips, as the web's: every order, or one kitchen status. */
export type OrdersFilter = 'All' | KitchenStatus;

export const ORDERS_FILTERS: readonly OrdersFilter[] = [
  'All',
  'Preparing',
  'Ready',
  'Out for delivery',
  'Delivered',
  'Cancelled',
];

/** A filter's name in the current language; the ids stay English. */
export const filterLabel = (filter: OrdersFilter): string =>
  filter === 'All' ? t('orders.status.all') : kitchenStatusLabel(filter);

/** An order the restaurant has not answered yet is under All only: the kitchen has nothing to say of it. */
export const matchesFilter = (order: CustomerOrder, filter: OrdersFilter): boolean =>
  filter === 'All' || (!order.waiting && order.status === filter);

/** How many orders each chip holds. */
/**
 * How many orders each chip has. All is the server's totalRecords when it
 * gives one, as the web shows it, and never fewer than the orders shown.
 */
export function filterCounts(orders: readonly CustomerOrder[], totalRecords?: number): Record<OrdersFilter, number> {
  const counts = Object.fromEntries(ORDERS_FILTERS.map(filter => [filter, 0])) as Record<OrdersFilter, number>;
  for (const order of orders) {
    for (const filter of ORDERS_FILTERS) {
      if (matchesFilter(order, filter)) {
        counts[filter] += 1;
      }
    }
  }
  counts.All = Math.max(counts.All, totalRecords ?? 0);
  return counts;
}

/** A self checkout order's card steps: Placed, Preparing, Ready. */
const TABLE_STEPS = 3;

const ACTIVE: readonly KitchenStatus[] = ['Preparing', 'Ready', 'Out for delivery'];

/** Accepted and still with the kitchen or the rider: the web's live orders, which can be tracked. */
export const isActiveOrder = (order: CustomerOrder): boolean => !order.waiting && ACTIVE.includes(order.status);

/**
 * How far along Placed → Preparing → Ready → Out for delivery the card's
 * small progress is (0-3); none once delivered or cancelled.
 */
export function miniProgressStep(order: CustomerOrder): number | null {
  if (order.waiting) {
    return 0;
  }
  // A self checkout order ends at Ready: once there (or served), every step is done.
  if (order.table && order.status !== 'Cancelled') {
    return order.status === 'Preparing' ? 1 : TABLE_STEPS;
  }
  const index = ACTIVE.indexOf(order.status);
  return index < 0 ? null : index + 1;
}

/**
 * The card's steps, as labels: Placed → Preparing → Ready, then Out for
 * delivery; a self checkout (table) order ends at Ready, as on the web.
 */
export function miniProgressStages(order: CustomerOrder): string[] {
  const kitchen = [t('orders.status.placed'), t('orders.status.preparing'), t('orders.status.ready')];
  return order.table ? kitchen : [...kitchen, t('orders.status.outForDelivery')];
}

const KITCHEN_STEPS: readonly { status: KitchenStatus | 'Placed'; key: string; icon: IconName }[] = [
  { status: 'Placed', key: 'placed', icon: 'check' },
  { status: 'Preparing', key: 'preparing', icon: 'clock' },
  { status: 'Ready', key: 'ready', icon: 'bag' },
  { status: 'Out for delivery', key: 'outForDelivery', icon: 'bike' },
  { status: 'Delivered', key: 'delivered', icon: 'home' },
];

/**
 * The order's way from Placed to Delivered, as the web's details panel
 * shows it. A cancelled order is crossed out after Placed.
 */
export function kitchenSteps(order: CustomerOrder): ProgressStep[] {
  const cancelled = !order.waiting && order.status === 'Cancelled';
  // The step the order is on: 0 while waiting, 5 (past the end) once delivered.
  const at = order.waiting || cancelled ? 0 : order.status === 'Delivered' ? 5 : ACTIVE.indexOf(order.status) + 1;
  const steps = KITCHEN_STEPS.map((step, index) => {
    const rejected = cancelled && index === 1;
    const state: StepState = rejected
      ? 'rejected'
      : index === 0 || index < at
        ? 'done'
        : index === at
          ? 'current'
          : 'todo';
    return {
      key: step.key,
      label: rejected ? kitchenStatusLabel('Cancelled') : t(`orders.status.${step.key}`),
      state,
      icon: step.icon,
    };
  });
  // A self checkout (table) order ends at Ready, as its card and live order
  // show it (the web's Placed, Preparing, Ready): ticked once it gets there.
  return order.table
    ? steps
        .slice(0, TABLE_STEPS)
        .map(step => (step.state === 'current' && at >= TABLE_STEPS - 1 ? { ...step, state: 'done' as const } : step))
    : steps;
}

const KITCHEN_TONE: Record<KitchenStatus, BadgeTone> = {
  Preparing: 'info',
  Ready: 'accent',
  'Out for delivery': 'solid',
  Delivered: 'success',
  Cancelled: 'danger',
};

/** The status pill's colour. */
export const kitchenTone = (status: KitchenStatus): BadgeTone => KITCHEN_TONE[status];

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

/** How many orders are still going: waiting for the restaurant, or with the kitchen or the rider. */
export const liveOrderCount = (orders: readonly CustomerOrder[] | undefined): number =>
  (orders ?? []).filter(order => order.waiting || isActiveOrder(order)).length;

export type ProgressStage = 'sending' | 'waiting' | 'accepted' | 'confirmed' | 'rejected' | 'placed';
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
  // The web's "completing": accepted, the payment being confirmed.
  accepted: ['done', 'done', 'current', 'todo'],
  // The web's "completed": paid, and the kitchen has it.
  confirmed: ['done', 'done', 'done', 'done'],
  rejected: ['done', 'rejected', 'todo', 'todo'],
  placed: ['done', 'todo', 'todo', 'todo'],
};

export function orderSteps(stage: ProgressStage, flow: OrderFlow = 'food'): ProgressStep[] {
  const [sent, accept, payment, prepare] = STEP_STATES[stage];
  return [
    { key: 'sent', label: CHECKOUT.flow.sent, state: sent, icon: 'check' },
    {
      key: 'accept',
      label: accept === 'rejected' ? t('app.orders.rejected') : storeCopy(flow).accepted,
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
 * loaded) or is being reloaded for an order it lacks (one accepted a moment
 * ago is not in the list loaded before); gone only when neither is the case.
 */
export function orderDetailView({
  found,
  loaded,
  searching = false,
}: {
  found: boolean;
  loaded: boolean;
  searching?: boolean;
}): 'order' | 'loading' | 'missing' {
  if (found) {
    return 'order';
  }
  return loaded && !searching ? 'missing' : 'loading';
}
