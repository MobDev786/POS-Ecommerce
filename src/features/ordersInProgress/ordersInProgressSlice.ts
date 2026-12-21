import { createSelector, createSlice, type PayloadAction } from '@reduxjs/toolkit';

import type { BasketLine } from '../basket/basketSlice';
import { lineKey } from '../basket/recipeLines';
import { STATUS_REJECTED } from '../checkout/hubEvents';
import type { MerchantId } from '../../types';
import { isOpen, onOrdersCard, orderKey, type OrderInProgress, type OrderStatus } from './orderRules';

/**
 * Orders in progress, saved on the device (redux-persist) so each is finished
 * after a restart. The web keeps the same list in localStorage.
 */

export type OrdersInProgressState = { orders: OrderInProgress[] };

const initialState: OrdersInProgressState = { orders: [] };

const ordersInProgressSlice = createSlice({
  name: 'ordersInProgress',
  initialState,
  reducers: {
    /** A placed store order; newest first. */
    orderAdded: (state, action: PayloadAction<OrderInProgress>) => {
      state.orders = [action.payload, ...state.orders.filter(order => order.key !== action.payload.key)];
    },

    orderUpdated: (
      state,
      action: PayloadAction<{ key: string; changes: Partial<OrderInProgress>; now: number }>,
    ) => {
      const order = state.orders.find(candidate => candidate.key === action.payload.key);
      if (order) {
        Object.assign(order, action.payload.changes, { updatedAt: action.payload.now });
      }
    },

    ordersReplaced: (state, action: PayloadAction<OrderInProgress[]>) => {
      state.orders = action.payload;
    },

    /** Only a finished order can be dismissed; an open one still has to be finished. */
    orderDismissed: (state, action: PayloadAction<string>) => {
      state.orders = state.orders.filter(order => order.key !== action.payload || isOpen(order));
    },
  },
});

export const { orderAdded, orderUpdated, ordersReplaced, orderDismissed } = ordersInProgressSlice.actions;
export const ordersInProgressReducer = ordersInProgressSlice.reducer;

type RootSlice = { ordersInProgress: OrdersInProgressState };

export const selectOrdersInProgress = (state: RootSlice) => state.ordersInProgress.orders;
/** The orders the card and pill show: accepted ones have moved to My orders. */
export const selectOrdersOnCard = createSelector([selectOrdersInProgress], onOrdersCard);
export const selectOpenOrders = createSelector([selectOrdersInProgress], orders => orders.filter(isOpen));

/* ------------------------------- migration ------------------------------- */

type OldStoreOrder = {
  siteHash?: string;
  outletEnc?: string;
  salesOrderID?: string;
  orderId?: number;
  receiptCode?: string;
  total?: number;
  statusId?: number;
  paymentDone?: boolean;
  statusDone?: boolean;
};

type OldCheckout = {
  merchantId?: MerchantId | null;
  merchantName?: string;
  lines?: BasketLine[];
  address?: { addressLine1?: string; addressLine2?: string; city?: string; recipientPhone?: string } | null;
  orders?: OldStoreOrder[];
};

/**
 * A checkout the single-checkout version saved mid-order becomes orders in
 * progress, as the web carries over its old waiting checkout: payment and
 * status flags are kept, so nothing is paid twice.
 */
export function migrateCheckout(checkout: unknown, now: number): OrderInProgress[] {
  const old = (checkout ?? {}) as OldCheckout;
  if (!Array.isArray(old.orders)) {
    return [];
  }
  const lines = old.lines ?? [];
  const address = old.address ?? null;
  return old.orders
    .filter(order => order.orderId && order.salesOrderID)
    .map(order => {
      const status: OrderStatus = order.statusDone
        ? order.statusId === STATUS_REJECTED
          ? 'rejected'
          : 'confirmed'
        : 'pending';
      const siteHash = (order.siteHash ?? '').replace(/ /g, '+');
      return {
        key: orderKey(siteHash, order.orderId as number),
        siteHash,
        merchantId: (old.merchantId ?? '') as MerchantId,
        storeName: old.merchantName ?? '',
        salesOrderID: order.salesOrderID as string,
        orderId: order.orderId as number,
        receiptCode: order.receiptCode ?? '',
        outletEnc: order.outletEnc ?? '',
        items: lines.map(line => ({
          key: lineKey(line),
          name: line.name,
          qty: line.quantity,
          unitPrice: line.unitPrice,
          amount: line.unitPrice * line.quantity,
          line,
        })),
        subtotal: order.total ?? 0,
        tax: 0,
        discount: 0,
        deliveryFee: 0,
        total: order.total ?? 0,
        promoCodeIDs: [],
        savings: 0,
        address: address ? [address.addressLine1, address.addressLine2, address.city].filter(Boolean).join(', ') : '',
        phone: address?.recipientPhone ?? '',
        status,
        statusId: order.statusId ?? null,
        paymentDone: Boolean(order.paymentDone),
        statusDone: Boolean(order.statusDone),
        error: '',
        createdAt: now,
        updatedAt: now,
      };
    });
}
