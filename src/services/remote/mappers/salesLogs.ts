import {
  ORDERS_PAGE_SIZE,
  type CustomerOrder,
  type CustomerOrderItem,
  type CustomerOrderPage,
} from '../../../features/orders/customerOrder';
import { isSuccessCode, unwrap, type RemoteEnvelope } from '../httpClient';
import { text, toMoney } from './common';
import { idNumber } from './orderCalls';
import { COMPLETE_ON_ACCEPT, orderStatusFromLog, shownStatus, trackingStatusOf } from '../../../features/orders/orderTracking';
import { t } from '../../../i18n/setup';

/** The web sends this fixed outlet; the backend finds the customer from the token. */
export const SALES_LOGS_OUTLET = '1&&_afec-e128-492c-bb5f-3a6030dcad07';

type SaleTrackDto = {
  salesOrderItemID?: string;
  orderTrackingID?: string | null;
  /** The item's kitchen tracking: 1 placed … 4 served, 5 cancelled. */
  orderTrackingStatusID?: number | string | null;
  status?: string | null;
  name?: string;
  note?: string | null;
  quantity?: number;
  discount?: number | string;
  promotionName?: string | null;
  totalPrice?: number | string;
};

type SalesLogDto = {
  siteHash?: string;
  outletName?: string | null;
  paymentMethod?: string | null;
  salesOrderID?: string;
  receiptCode?: string;
  sellDate?: string;
  salesOrderStatusID?: number;
  statusName?: string | null;
  cancelReason?: string | null;
  rejectionReason?: string | null;
  rejectReason?: string | null;
  statusReason?: string | null;
  reason?: string | null;
  deliveryFee?: number | string;
  addressLine1?: string | null;
  addressLine2?: string | null;
  city?: string | null;
  saleAttributes?: string[] | null;
  saleTrack?: SaleTrackDto[] | null;
};

const optional = (value: string | null | undefined): string | undefined => text(value) || undefined;

const mapItem = (dto: SaleTrackDto): CustomerOrderItem => ({
  id: text(dto.salesOrderItemID),
  trackingId: optional(dto.orderTrackingID),
  name: text(dto.name),
  note: optional(dto.note),
  quantity: Number(dto.quantity ?? 1) || 1,
  price: toMoney(dto.totalPrice),
  discount: toMoney(dto.discount),
  promotionName: optional(dto.promotionName),
});

/** The table a sale was placed at, as the POS names it: "Table 9908" in saleAttributes gives "9908". */
function posTable(dto: SalesLogDto): Pick<CustomerOrder, 'table' | 'tableNumber'> {
  const label = (dto.saleAttributes ?? []).map(attribute => text(attribute)).find(attribute => attribute.startsWith('Table '));
  const number = label?.slice('Table '.length).trim();
  return number ? { table: t('callWaiter.table', { table: number }), tableNumber: number } : {};
}

function mapOrder(dto: SalesLogDto): CustomerOrder {
  const siteHash = text(dto.siteHash);
  const salesOrderID = text(dto.salesOrderID);
  const orderId = idNumber(salesOrderID);
  const tracks = dto.saleTrack ?? [];
  const kitchen = orderStatusFromLog({
    saleStatusId: dto.salesOrderStatusID,
    statusName: dto.statusName ?? undefined,
    items: tracks.map(track => ({ trackingStatusId: track.orderTrackingStatusID, statusName: track.status ?? undefined })),
  });
  // Every order here was accepted: shown as shownStatus shows it while no event says when it is completed.
  // An online sale with no kitchen tracking is not held at Ready: its sale status is all there is (as the web).
  const table = posTable(dto);
  const atTable = Boolean(table.table);
  const tracked = tracks.some(track => trackingStatusOf(track.orderTrackingStatusID));
  const holding = COMPLETE_ON_ACCEPT && (atTable || tracked);
  const items = tracks.map((track, index) => ({ ...mapItem(track), status: shownStatus(kitchen.items[index], atTable, holding) }));
  const reason = [dto.cancelReason, dto.rejectionReason, dto.rejectReason, dto.statusReason, dto.reason]
    .map(part => text(part))
    .find(Boolean);
  const deliveryFee = toMoney(dto.deliveryFee);
  const address = [dto.addressLine1, dto.addressLine2, dto.city].map(part => text(part)).filter(Boolean);

  return {
    key: `${siteHash}#${orderId}`,
    orderId,
    salesOrderID,
    siteHash,
    receiptCode: text(dto.receiptCode),
    restaurant: optional(dto.outletName),
    payment: optional(dto.paymentMethod),
    placedAt: text(dto.sellDate),
    statusId: Number(dto.salesOrderStatusID ?? 0),
    statusName: optional(dto.statusName),
    status: shownStatus(kitchen.status, atTable, holding),
    reason,
    ...table,
    address: address.length ? address.join(', ') : undefined,
    deliveryFee,
    total: items.reduce((sum, item) => sum + item.price - item.discount, deliveryFee),
    items,
  };
}

/** GetSalesLogs' data, newest order first. */
export function mapSalesLogs(data: unknown): CustomerOrder[] {
  const tracks = (data as { tracks?: SalesLogDto[] } | null)?.tracks;
  if (!Array.isArray(tracks)) {
    return [];
  }
  return tracks
    .map(mapOrder)
    .sort((a, b) => (a.placedAt < b.placedAt ? 1 : a.placedAt > b.placedAt ? -1 : 0));
}

/**
 * The orders in a GetSalesLogs answer. An account with no orders can come
 * back as a success with no data, which is an empty list, not a failure.
 */
export function ordersFromEnvelope(envelope: RemoteEnvelope<unknown>): CustomerOrder[] {
  if ((envelope.data === null || envelope.data === undefined) && isSuccessCode(envelope.msgCode)) {
    return [];
  }
  return mapSalesLogs(unwrap(envelope, t('app.errors.ordersFailed')));
}

/** GetSalesLogs' body for one page of My orders. */
export const salesLogsBody = (page: number, pageSize = ORDERS_PAGE_SIZE) => ({
  OutletID: SALES_LOGS_OUTLET,
  CurrentPageNo: page,
  PageSize: pageSize,
});

type PagingDto = { totalRecords?: number; currentPageNo?: number; hasMore?: boolean };

/**
 * One page of My orders. An answer without paging fields (the backend before
 * paging) is the whole list, so nothing follows it.
 */
/**
 * Each order with its store's business type, by its siteHash: GetSalesLogs
 * does not say it, the store lists do (storeTypes).
 */
export function withBusinessTypes(
  page: CustomerOrderPage,
  typeOf: (siteHash: string) => number | undefined,
): CustomerOrderPage {
  return {
    ...page,
    orders: page.orders.map(order => {
      const businessTypeId = typeOf(order.siteHash);
      return businessTypeId ? { ...order, businessTypeId } : order;
    }),
  };
}

export function orderPageFromEnvelope(envelope: RemoteEnvelope<unknown>, page: number): CustomerOrderPage {
  const orders = ordersFromEnvelope(envelope);
  const paging = (envelope.data ?? null) as PagingDto | null;
  return {
    orders,
    page: Number(paging?.currentPageNo) || page,
    hasMore: paging?.hasMore === true,
    totalRecords: Number(paging?.totalRecords) || orders.length,
  };
}
