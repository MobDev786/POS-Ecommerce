import type { DeliveryAddress } from '../../../features/addresses/addressRules';
import { RemoteError } from '../httpClient';
import { suffixId } from './common';

/**
 * The web storefront's delivery order calls, body for body: PlaceTransitOrder,
 * then (once the POS accepts and creates the sale) SaveDelivery,
 * AddSalesOrderPayments and PostMainSaleStatus.
 */

export const CASH_REG_PAYMENT_ID = '-1&&_a3d9-7e20-40bc-9ad4-847001940e19';
export const PAYMENT_TYPE_ID = '1&&_6f68-192a-4ec0-adef-2004d3fc81e6';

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

/**
 * SaveDelivery's body without the sale: kept with a transit order and sent
 * (with the salesOrderID the POS created) once the restaurant accepts.
 */
export function deliveryBody(outletEnc: string, siteHash: string, address: DeliveryAddress, deliveryFee = 0) {
  return {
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
    deliveryFee,
    deliveryNotes: address.notes || '',
  };
}

export type TransitOrderInput = {
  sale: unknown;
  outletEnc: string;
  /** Euros, the sale's AmountToPay. */
  total: number;
  promoCodeIDs: string[];
  /** Euros the promotions took off. */
  savings: number;
  orderType: 'Pickup' | 'Delivery';
};

/**
 * PlaceTransitOrder's body, as the web sends it: the sale, plus the payment
 * and status the POS posts once it accepts (SalesOrderID left empty).
 */
export function transitOrderBody({ sale, outletEnc, total, promoCodeIDs, savings, orderType }: TransitOrderInput) {
  return {
    Sale: sale,
    Payment: { ...paymentBody('', total) },
    Status: {
      BehaviorName: 3,
      SalesOrderID: '',
      SalesOrderStatusID: '',
      CreditAmount: 0,
      PromoCodeID: promoCodeIDs,
      OutletID: outletEnc,
      TotalSavings: savings,
      Balance: total,
      Change: 0,
      ActionLog: [] as unknown[],
    },
    OrderType: orderType,
  };
}

/** PlaceTransitOrder's answer: GENERAL_SUCCESS with the transit order id in data, or a failure. */
export function transitOrderIdOf(body: unknown): number {
  const envelope = (body ?? {}) as Envelope & { message?: string };
  const id = parseInt(String((envelope as { data?: unknown }).data ?? ''), 10);
  if (envelope.msgCode !== 'GENERAL_SUCCESS' || !(id > 0)) {
    const reason = envelope.msgCode && envelope.msgCode !== 'GENERAL_SUCCESS' ? envelope.msgDescription?.trim() : '';
    throw new RemoteError(400, reason || envelope.message || 'Your order could not be placed.');
  }
  return id;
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
