import type { DeliveryAddress } from '../../../features/addresses/addressRules';
import { RemoteError } from '../httpClient';
import { suffixId } from './common';

/**
 * The web storefront's delivery order calls, body for body:
 * PostMainSale → PostMainSaleHelper → SaveDelivery, then (once the restaurant
 * accepts) AddSalesOrderPayments and PostMainSaleStatus.
 */

export const REGISTER_ID = '-1&&_a1f3-bd33-4e1e-b607-723384cb0661';
export const CASH_REG_PAYMENT_ID = '-1&&_a3d9-7e20-40bc-9ad4-847001940e19';
export const PAYMENT_TYPE_ID = '1&&_6f68-192a-4ec0-adef-2004d3fc81e6';
export const NEW_SALE_STATUS_ID = '12&&_9efa-1ea9-4faf-88ed-a48e65b46643';

/** /Sell/* answers may be a JSON string; unreadable becomes null (as the web). */
export function parseSellBody(body: unknown): unknown {
  if (typeof body !== 'string') {
    return body;
  }
  if (!body) {
    return null;
  }
  try {
    return JSON.parse(body);
  } catch {
    return null;
  }
}

/** The number in an encoded id ("123&&_x" → 123). */
export const idNumber = (enc: unknown): number => parseInt(String(enc).split('&&')[0], 10);

type Envelope = { msgCode?: string; msgDescription?: string; result?: unknown; data?: Record<string, unknown> };

/** A failure code throws; a body without one passes, as the web reads it. */
export function assertSellOk(body: unknown, fallback: string): void {
  const envelope = (body ?? {}) as Envelope;
  if (envelope.msgCode && envelope.msgCode !== 'GENERAL_SUCCESS') {
    throw new RemoteError(400, envelope.msgDescription?.trim() || fallback);
  }
}

/** PostMainSale's data, sent on to the Helper with the fixed ids and DI_COPY. */
export function helperBody(saleData: Record<string, unknown>, outletEnc: string): Record<string, unknown> {
  return {
    ...saleData,
    E_OutletID: outletEnc,
    E_RegisterID: REGISTER_ID,
    CashRegPaymentID: CASH_REG_PAYMENT_ID,
    E_SalesOrderStatusID: NEW_SALE_STATUS_ID,
    BehaviorName: 1,
    DI_COPY: idNumber(saleData.result),
  };
}

/** The Helper's answer is the sales order id; without it the order failed. */
export function helperSalesOrderId(body: unknown): string {
  const envelope = (body ?? {}) as Envelope;
  const result = envelope.data?.result ?? envelope.result;
  if (!result) {
    throw new RemoteError(502, 'Checkout did not return a sales order ID.');
  }
  return String(result);
}

export function saveDeliveryBody(
  salesOrderID: string,
  outletEnc: string,
  siteHash: string,
  address: DeliveryAddress,
) {
  return {
    salesOrderID,
    outletID: outletEnc,
    siteHash,
    recipientName: address.recipientName || '',
    recipientPhone: address.recipientPhone || null,
    addressLine1: address.addressLine1 || null,
    addressLine2: address.addressLine2 || null,
    city: address.city || null,
    postalCode: address.postalCode || null,
    latitude: address.latitude ?? null,
    longitude: address.longitude ?? null,
    deliveryFee: 0,
    deliveryNotes: address.notes || '',
  };
}

/** `total` is in euros, as the sale's AmountToPay. */
export function paymentBody(salesOrderID: string, total: number) {
  return {
    BehaviorName: 1,
    SalesOrderID: salesOrderID,
    PaymentTypeID: PAYMENT_TYPE_ID,
    PaymentAmount: total,
    CustomerID: '',
    CashRegPaymentID: CASH_REG_PAYMENT_ID,
  };
}

export type OrderRef = { salesOrderID: string; outletEnc: string; total: number };

/** The order's promotions: their ids, and what they saved in euros. */
export type StatusPromotions = { ids: string[]; savings: number };

export function statusBody(
  order: OrderRef,
  statusId: number,
  enc: (id: number | string) => string = id => suffixId(id),
  promotions: StatusPromotions = { ids: [], savings: 0 },
) {
  return {
    BehaviorName: 3,
    SalesOrderID: order.salesOrderID,
    SalesOrderStatusID: enc(statusId),
    CreditAmount: 0,
    PromoCodeID: promotions.ids,
    OutletID: order.outletEnc,
    TotalSavings: promotions.savings,
    Balance: order.total,
    Change: 0,
    ActionLog: [] as unknown[],
  };
}
