import type { CheckoutState } from '../checkout/checkoutSlice';
import { STATUS_ACCEPTED, STATUS_REJECTED } from '../checkout/hubEvents';
import type { CustomerOrder } from './customerOrder';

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
      return 'Waiting for the restaurant';
    case STATUS_ACCEPTED:
      return 'Accepted';
    case STATUS_REJECTED:
      return 'Rejected';
    default:
      return 'Order placed';
  }
}

export type OrdersFilter = 'All' | 'Waiting' | 'Accepted' | 'Rejected';

export const ORDERS_FILTERS: readonly OrdersFilter[] = ['All', 'Waiting', 'Accepted', 'Rejected'];

const FILTER_STATUS: Record<Exclude<OrdersFilter, 'All'>, number> = {
  Waiting: STATUS_WAITING,
  Accepted: STATUS_ACCEPTED,
  Rejected: STATUS_REJECTED,
};

export const matchesFilter = (order: CustomerOrder, filter: OrdersFilter): boolean =>
  filter === 'All' || order.statusId === FILTER_STATUS[filter];

export type ProgressStage = 'sending' | 'waiting' | 'accepted' | 'paid' | 'rejected' | 'placed';
export type StepState = 'done' | 'current' | 'rejected' | 'todo';
export type ProgressStep = {
  key: 'sent' | 'accept' | 'payment' | 'prepare';
  label: string;
  state: StepState;
};

const STEP_STATES: Record<ProgressStage, [StepState, StepState, StepState, StepState]> = {
  sending: ['current', 'todo', 'todo', 'todo'],
  waiting: ['done', 'current', 'todo', 'todo'],
  accepted: ['done', 'done', 'current', 'todo'],
  paid: ['done', 'done', 'done', 'todo'],
  rejected: ['done', 'rejected', 'todo', 'todo'],
  placed: ['done', 'todo', 'todo', 'todo'],
};

export function orderSteps(stage: ProgressStage): ProgressStep[] {
  const [sent, accept, payment, prepare] = STEP_STATES[stage];
  return [
    { key: 'sent', label: 'Order sent', state: sent },
    { key: 'accept', label: accept === 'rejected' ? 'Rejected' : 'Restaurant accepts', state: accept },
    { key: 'payment', label: 'Payment confirmed', state: payment },
    { key: 'prepare', label: 'Being prepared', state: prepare },
  ];
}

export function stageForStatusId(statusId: number): ProgressStage {
  switch (statusId) {
    case STATUS_WAITING:
      return 'waiting';
    // The payment is recorded as soon as the restaurant accepts.
    case STATUS_ACCEPTED:
      return 'paid';
    case STATUS_REJECTED:
      return 'rejected';
    default:
      return 'placed';
  }
}

export function stageForCheckout(state: CheckoutState): ProgressStage {
  const { orders } = state;
  if (state.rejected) {
    return 'rejected';
  }
  if (!orders.some(order => order.salesOrderID)) {
    return 'sending';
  }
  if (orders.length > 0 && orders.every(order => order.paymentDone)) {
    return 'paid';
  }
  if (orders.length > 0 && orders.every(order => order.statusId === STATUS_ACCEPTED)) {
    return 'accepted';
  }
  return 'waiting';
}
