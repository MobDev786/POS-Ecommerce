import type { MerchantId } from '../../types';
import type { ProgressStep } from '../orders/orderProgress';
import type { CustomerOrder } from '../orders/customerOrder';
import type { KitchenStatus } from '../orders/orderTracking';
import type { TableSession } from './dineInSlice';
import type { OrderInProgress } from '../ordersInProgress/orderRules';
import type { NewOrder } from '../ordersInProgress/orderRunner';
import type { BasketLine } from '../basket/basketSlice';
import { lineKey } from '../basket/recipeLines';
import type { PromotionMap } from '../promotions/promotionEngine';
import type { TableOrderResult } from './api/dineInApi';

/**
 * Where a sent table order stands. With its order in progress the app
 * follows the restaurant's answer (the POS sends one over the order hub);
 * without one (development, or a reply without a transit id) all it knows
 * is that the order was sent.
 */
export type TableOrderStage = 'sent' | 'waiting' | 'accepted' | 'rejected';

export function tableOrderStage(order: Pick<OrderInProgress, 'status'> | undefined): TableOrderStage {
  if (!order) {
    return 'sent';
  }
  if (order.status === 'confirmed') {
    return 'accepted';
  }
  return order.status === 'rejected' ? 'rejected' : 'waiting';
}

/**
 * A sent table order's steps: sent, the restaurant's answer, preparing,
 * brought to the table. Accepted, it moves on to preparing; the live order
 * follows it from there.
 */
export function tableOrderSteps(
  labels: { sent: string; accepted: string; rejected: string; preparing: string; served: string },
  stage: TableOrderStage,
): ProgressStep[] {
  const sent: ProgressStep = { key: 'sent', label: labels.sent, state: 'done', icon: 'check' };
  const served: ProgressStep = { key: 'served', label: labels.served, state: 'todo', icon: 'bag' };
  if (stage === 'sent') {
    return [sent, { key: 'preparing', label: labels.preparing, state: 'current', icon: 'store' }, served];
  }
  const accept: ProgressStep =
    stage === 'rejected'
      ? { key: 'accept', label: labels.rejected, state: 'rejected', icon: 'store' }
      : { key: 'accept', label: labels.accepted, state: stage === 'accepted' ? 'done' : 'current', icon: 'store' };
  const preparing: ProgressStep = {
    key: 'preparing',
    label: labels.preparing,
    state: stage === 'accepted' ? 'current' : 'todo',
    icon: 'bag',
  };
  return [sent, accept, preparing, served];
}

/** Done after a table order: My orders on All, with nothing to go back to. */
export function tableOrderDoneState() {
  return {
    index: 0,
    routes: [{ name: 'Main' as const, params: { screen: 'OrdersTab' as const, params: { filter: 'All' as const } } }],
  };
}

/** Accepted, a table order is followed on its live order: Preparing, Ready, Served. */
export const opensLiveOrder = (stage: TableOrderStage): boolean => stage === 'accepted';

/**
 * The sent screen's Track order, beside Done: waiting (disabled) until the
 * restaurant accepts, then it opens the live order. None when there is no
 * order to follow (not kept on the phone, or not accepted).
 */
export function tableTrackButton(stage: TableOrderStage): 'waiting' | 'track' | null {
  if (stage === 'accepted') {
    return 'track';
  }
  return stage === 'waiting' ? 'waiting' : null;
}

/** The live order over My orders: closing it lands on My orders, with nothing else to go back to. */
export function tableLiveOrderState(orderKey: string) {
  return {
    index: 1,
    routes: [
      { name: 'Main' as const, params: { screen: 'OrdersTab' as const, params: { filter: 'All' as const } } },
      { name: 'LiveOrder' as const, params: { orderKey } },
    ],
  };
}

const sameStore = (a: string, b: string) => a.replace(/ /g, '+') === b.replace(/ /g, '+');

/**
 * The table a kitchen update ends: a table order turning served ends the
 * visit (see tableOrderCompleted). Its own table from the app's copy of the
 * order; once that copy is gone, the table here when the order is from this
 * store. Nothing for any other update.
 */
export function tableToEndWhenServed(
  before: Pick<CustomerOrder, 'status' | 'table' | 'siteHash'> | undefined,
  after: KitchenStatus | undefined,
  local: Pick<OrderInProgress, 'siteHash' | 'tableId'> | undefined,
  table: Pick<TableSession, 'siteHash' | 'tableId'> | null,
): { siteHash: string; tableId: number } | undefined {
  if (!before?.table || after !== 'Delivered' || before.status === 'Delivered') {
    return undefined;
  }
  if (local?.tableId != null) {
    return { siteHash: local.siteHash, tableId: local.tableId };
  }
  return table && sameStore(table.siteHash, before.siteHash) ? { siteHash: table.siteHash, tableId: table.tableId } : undefined;
}

/**
 * The basket is a table order when every line is the table restaurant's, as
 * on the web: a basket with another store's items is a delivery order.
 */
export function isTableBasket(table: TableSession | null, stores: readonly { merchantId: MerchantId }[]) {
  return Boolean(table && stores.length === 1 && stores[0].merchantId === table.merchantId);
}

/**
 * Whether a restaurant's menu is being read at one of its tables: the table
 * there is active, or a QR scan just opened it and the table is starting. A
 * table menu leaves out delivery, pickup, scheduling and booking.
 */
export function isTableMenu(
  table: TableSession | null,
  merchantId: MerchantId,
  arrivedByScan: boolean,
) {
  return arrivedByScan || table?.merchantId === merchantId;
}

export type PlaceOrderStep = 'not-near' | 'sign-in' | 'send';

/**
 * What tapping Place order does next. Location comes first, so nobody signs
 * up only to learn they are too far away; then a guest signs in; then send.
 */
export function placeOrderStep({
  hasSession,
  isNear,
}: {
  hasSession: boolean;
  isNear: boolean;
}): PlaceOrderStep {
  if (!isNear) {
    return 'not-near';
  }
  return hasSession ? 'send' : 'sign-in';
}

/**
 * Adding from another restaurant starts a fresh basket. While a table is
 * active that can drop something the customer cares about, so say what:
 * - 'table-order': the basket is the table order and the item is from elsewhere;
 * - 'other-basket': the item is for the table and the basket is from elsewhere.
 * Anything else behaves as the app always has.
 */
export function basketSwitchPrompt(
  table: TableSession | null,
  basket: { merchantId: MerchantId | null; lineCount: number },
  merchantId: MerchantId,
): 'table-order' | 'other-basket' | null {
  if (!table || !basket.merchantId || basket.lineCount === 0 || basket.merchantId === merchantId) {
    return null;
  }
  if (basket.merchantId === table.merchantId) {
    return 'table-order';
  }
  return merchantId === table.merchantId ? 'other-basket' : null;
}

/**
 * A sent table order as the phone keeps it, so the restaurant's answer (the
 * POS answers SelfCheckout's transit id on the order hub) can be followed and
 * the order shown in My orders. Null without a transit id: no answer could be
 * matched to it. Euros from here on, as orders in progress keep them.
 */
export function tableNewOrder(
  table: TableSession,
  lines: readonly BasketLine[],
  discounts: PromotionMap,
  result: Pick<TableOrderResult, 'transitOrderId' | 'total' | 'tax' | 'tableNumber'>,
  keyOf: (line: BasketLine) => string = lineKey,
): NewOrder | null {
  const transitOrderId = result.transitOrderId;
  if (!transitOrderId) {
    return null;
  }
  const items = lines.map(line => {
    const gross = line.unitPrice * line.quantity;
    const off = Math.min(discounts[keyOf(line)]?.amount ?? 0, gross);
    return { key: keyOf(line), name: line.name, qty: line.quantity, unitPrice: line.unitPrice, amount: gross - off, line };
  });
  const cents = (value: number) => Math.round(value) / 100;
  const subtotal = cents(items.reduce((sum, item) => sum + item.unitPrice * item.qty, 0));
  const net = cents(items.reduce((sum, item) => sum + item.amount, 0));
  const discount = Math.round((subtotal - net) * 100) / 100;
  return {
    siteHash: table.siteHash,
    merchantId: table.merchantId,
    storeName: table.restaurantName,
    transit: true,
    transitOrderId,
    orderId: transitOrderId,
    salesOrderID: '',
    receiptCode: String(transitOrderId),
    outletEnc: '',
    items,
    subtotal,
    tax: result.tax ?? 0,
    discount,
    deliveryFee: 0,
    total: result.total != null ? cents(result.total) : net,
    promoCodeIDs: lines.flatMap(line => (discounts[keyOf(line)]?.id ? [discounts[keyOf(line)]!.id] : [])),
    savings: discount,
    address: '',
    phone: '',
    delivery: null,
    tableId: table.tableId,
    ...(result.tableNumber ? { tableNumber: result.tableNumber } : {}),
  };
}
