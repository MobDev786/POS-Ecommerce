import type { CheckoutState } from './checkoutSlice';
import { STATUS_ACCEPTED, STATUS_REJECTED } from './hubEvents';

export type CheckoutStep = 'place' | 'delivery' | 'wait' | 'pay' | 'status' | 'cancel' | 'done';

/**
 * The first step not yet done. A rejection cancels without paying; an order
 * whose payment was made counts as accepted, so a restart never waits for an
 * event that won't come again.
 */
export function nextStep(state: Pick<CheckoutState, 'phase' | 'orders'>): CheckoutStep {
  const { orders } = state;
  if (state.phase === 'idle' || orders.length === 0) {
    return 'done';
  }
  if (orders.some(order => !order.salesOrderID)) {
    return 'place';
  }
  if (orders.some(order => !order.deliveryDone)) {
    return 'delivery';
  }
  const rejected = orders.filter(order => order.statusId === STATUS_REJECTED && !order.paymentDone);
  if (rejected.length > 0) {
    return rejected.some(order => !order.statusDone) ? 'cancel' : 'done';
  }
  const accepted = (order: (typeof orders)[number]) => order.statusId === STATUS_ACCEPTED || order.paymentDone;
  if (!orders.every(accepted)) {
    return 'wait';
  }
  if (orders.some(order => !order.paymentDone)) {
    return 'pay';
  }
  return orders.some(order => !order.statusDone) ? 'status' : 'done';
}
