import type { ToastMessage } from '../../components/ui/toastBus';
import type { OrderInProgress } from '../ordersInProgress/orderRules';
import type { CustomerOrder } from './customerOrder';
import { customerFlow } from './orderFlow';
import { isActiveOrder, kitchenNotice, kitchenStatusLabel } from './orderProgress';
import { applyTrackingEvent } from './orderTracking';
import { updateStatus, type TrackingUpdate } from './trackingUpdates';

/**
 * The kitchen's updates, followed app-wide while an order is going, so the
 * Home card and the customer hear of them on any screen.
 */

/** Listen while an order confirmed here, or one My orders shows as going, is with the kitchen or the rider. */
export function wantsKitchenUpdates(
  signedIn: boolean,
  inProgress: readonly Pick<OrderInProgress, 'status'>[],
  listed: readonly CustomerOrder[] | undefined,
): boolean {
  return signedIn && (inProgress.some(order => order.status === 'confirmed') || (listed ?? []).some(isActiveOrder));
}

/**
 * What to tell the customer of one update to an order My orders has: the
 * restaurant and what happened when the whole order moves on, as the web's
 * notices; the item when only one item does. Nothing when nothing changed.
 */
export function kitchenUpdateNotice(before: CustomerOrder | undefined, update: TrackingUpdate): ToastMessage | null {
  const status = updateStatus(update, before);
  if (!before || !status) {
    return null;
  }
  const after = applyTrackingEvent(before, {
    status,
    trackItemId: update.trackItemId,
    isAll: update.isAll,
    reason: update.reason,
  });
  const notice = kitchenNotice(status, update.reason, customerFlow(before));
  const itemLevel = !update.isAll && update.trackItemId !== null;
  const item = itemLevel ? after.items.find((candidate, index) => candidate.status !== before.items[index]?.status) : undefined;
  if (item) {
    const what = status === 'Cancelled' && update.reason ? update.reason : kitchenStatusLabel(status);
    return {
      key: `kitchen:${before.key}:${update.trackItemId}:${status}`,
      type: notice.type,
      title: notice.title,
      message: `${item.name}: ${what}`,
    };
  }
  if (after.status === before.status) {
    return null;
  }
  return {
    key: `kitchen:${before.key}:all:${status}`,
    type: notice.type,
    title: notice.title,
    message: before.restaurant ? `${before.restaurant}: ${notice.message}` : notice.message,
  };
}
