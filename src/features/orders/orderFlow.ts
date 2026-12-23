import i18n, { t } from '../../i18n/setup';
import { decodeMerchantId } from '../../services/remote/mappers/common';
import { RESTAURANT_BUSINESS_TYPES } from '../../services/remote/staticContent';

/**
 * How an order is worded, by what its store sells: a restaurant's or café's
 * order is cooked in a kitchen; a shop's is picked and packed. The web's
 * lines say "restaurant" and "kitchen", so a shop's order reads the app's
 * own line for it (app.retail.<the web's key>) where there is one.
 */
export type OrderFlow = 'food' | 'retail';

/** Food for cafés and restaurants (GetBusinessTypes 4 and 20), and when the type is not known. */
export const orderFlow = (businessTypeId: number | null | undefined): OrderFlow =>
  !businessTypeId || RESTAURANT_BUSINESS_TYPES.includes(businessTypeId) ? 'food' : 'retail';

/** An order's flow from its store's merchant id ("<businessTypeID>.<store>.<outlet>"). */
export const merchantFlow = (merchantId: string | null | undefined): OrderFlow =>
  orderFlow(decodeMerchantId(merchantId ?? '').businessTypeID);

/** A My orders order's flow, by its store's business type. */
export const customerFlow = (order: { businessTypeId?: number }): OrderFlow => orderFlow(order.businessTypeId);

/** Several orders at once (one placing): shop wording only when every one is from a shop. */
export const basketFlow = (flows: readonly OrderFlow[]): OrderFlow =>
  flows.length > 0 && flows.every(flow => flow === 'retail') ? 'retail' : 'food';

/** The web's keys that say otherwise for a shop's order, each with a line under app.retail. */
export const RETAIL_KEYS = [
  'orders.notice.confirmed',
  'orders.notice.onTheWay',
  'orders.notice.delivered',
  'orders.notice.cancelled',
  'checkout.toast.placedMessage',
  'checkout.flow.accepted',
  'checkout.scenario.waiting.title',
  'checkout.scenario.waiting.text',
  'checkout.scenario.completing.text',
  'checkout.scenario.completed.text',
  'checkout.scenario.cancelled.text',
  'inProgress.theRestaurant',
  'inProgress.keepShopping',
  'inProgress.stage.pending',
  'inProgress.stage.slow',
  'tracking.desc.preparing',
  'tracking.desc.delivered',
  'tracking.kitchenWorking',
  'tracking.badge.kitchen',
  'tracking.stage.preparing',
  'tracking.deliveredFresh',
  'headings.tracking.cooking',
] as const;

/** A line worded for the order's flow: a shop's own line when it has one, else the web's. */
export function orderText(key: string, flow: OrderFlow, options: Record<string, unknown> = {}): string {
  const retail = `app.retail.${key}`;
  return flow === 'retail' && i18n.exists(retail) ? t(retail, options) : t(key, options);
}
