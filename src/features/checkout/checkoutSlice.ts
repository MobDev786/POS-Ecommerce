import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { MerchantId } from '../../types';
import type { BasketLine } from '../basket/basketSlice';
import type { DeliveryAddress } from '../addresses/addressRules';
import type { PromotionMap } from '../promotions/promotionEngine';
import { matchEvent, STATUS_REJECTED, type HubEvent } from './hubEvents';

/**
 * A delivery order's progress, persisted so an order survives the app being
 * closed: each step is recorded as soon as it is done, and a resumed order
 * picks up at the first step not yet done (see checkoutSteps).
 */

export type StoreOrder = {
  siteHash: string;
  outletId: number;
  /** The encoded outlet id the sale was placed with; payment and status reuse it. */
  outletEnc?: string;
  salesOrderID?: string;
  orderId?: number;
  receiptCode?: string;
  /** Euros, as the sale's AmountToPay. */
  total: number;
  statusId?: number;
  deliveryDone: boolean;
  paymentDone: boolean;
  statusDone: boolean;
};

export type CheckoutPhase = 'idle' | 'placing' | 'waiting' | 'completing' | 'cancelling' | 'failed';

export type CheckoutState = {
  phase: CheckoutPhase;
  orders: StoreOrder[];
  /** OrderAccepted events for orders not stored yet, applied once they are. */
  pendingEvents: HubEvent[];
  /** The basket the order was placed from, and where it goes. */
  merchantId: MerchantId | null;
  /** Kept after the order ends, for the home screen's order card. */
  merchantName?: string;
  /** The finished order's receipt number, kept for the order card. */
  receiptCode?: string;
  lines: BasketLine[];
  /** Each line's discount, as validated; the sale and status send them. */
  promotions?: PromotionMap;
  address: DeliveryAddress | null;
  error?: string;
  /** SaveDelivery failed: the order stands, the customer is warned. */
  deliveryWarning?: string;
  rejected?: boolean;
  /** How the last order ended, kept (idle) for the screens to show. */
  outcome?: 'completed' | 'rejected';
};

const initialState: CheckoutState = {
  phase: 'idle',
  orders: [],
  pendingEvents: [],
  merchantId: null,
  lines: [],
  address: null,
};

/** Applies an event to its order; false when it isn't for one we have. */
function applyEvent(state: CheckoutState, event: HubEvent): boolean {
  const index = matchEvent(state.orders, event);
  if (index === -1) {
    return false;
  }
  const order = state.orders[index];
  // Our own status coming back, or a late event: the order is settled.
  if (order.statusDone) {
    return true;
  }
  order.statusId = event.statusId;
  if (event.statusId === STATUS_REJECTED) {
    state.rejected = true;
  }
  return true;
}

const bySite = (state: CheckoutState, siteHash: string) =>
  state.orders.find(order => order.siteHash === siteHash);

const checkoutSlice = createSlice({
  name: 'checkout',
  initialState,
  reducers: {
    checkoutStarted: (
      _state,
      action: PayloadAction<{
        merchantId: MerchantId;
        merchantName?: string;
        lines: BasketLine[];
        address: DeliveryAddress | null;
        orders: { siteHash: string; outletId: number }[];
        promotions?: PromotionMap;
      }>,
    ) => ({
      ...initialState,
      phase: 'placing',
      merchantId: action.payload.merchantId,
      merchantName: action.payload.merchantName,
      lines: action.payload.lines,
      promotions: action.payload.promotions ?? {},
      address: action.payload.address,
      orders: action.payload.orders.map(order => ({
        ...order,
        total: 0,
        deliveryDone: false,
        paymentDone: false,
        statusDone: false,
      })),
    }),

    orderPlaced: (
      state,
      action: PayloadAction<{
        siteHash: string;
        salesOrderID: string;
        orderId: number;
        receiptCode: string;
        outletEnc: string;
        total: number;
      }>,
    ) => {
      const order = bySite(state, action.payload.siteHash);
      if (!order) {
        return;
      }
      Object.assign(order, action.payload);
      state.pendingEvents = state.pendingEvents.filter(event => !applyEvent(state, event));
    },

    deliverySaved: (state, action: PayloadAction<{ siteHash: string; warning?: string }>) => {
      const order = bySite(state, action.payload.siteHash);
      if (order) {
        order.deliveryDone = true;
      }
      if (action.payload.warning) {
        state.deliveryWarning = action.payload.warning;
      }
    },

    hubEventReceived: (state, action: PayloadAction<HubEvent>) => {
      if (state.phase === 'idle' || applyEvent(state, action.payload)) {
        return;
      }
      const held = state.pendingEvents.some(
        event => event.orderId === action.payload.orderId && event.siteHash === action.payload.siteHash,
      );
      if (!held) {
        state.pendingEvents.push(action.payload);
      } else {
        state.pendingEvents = state.pendingEvents.map(event =>
          event.orderId === action.payload.orderId && event.siteHash === action.payload.siteHash
            ? action.payload
            : event,
        );
      }
    },

    /** Saved the moment AddSalesOrderPayments succeeds, so it is never sent twice. */
    paymentDone: (state, action: PayloadAction<{ siteHash: string }>) => {
      const order = bySite(state, action.payload.siteHash);
      if (order) {
        order.paymentDone = true;
      }
    },

    statusDone: (state, action: PayloadAction<{ siteHash: string }>) => {
      const order = bySite(state, action.payload.siteHash);
      if (order) {
        order.statusDone = true;
      }
    },

    phaseChanged: (state, action: PayloadAction<CheckoutPhase>) => {
      state.phase = action.payload;
      state.error = undefined;
    },

    checkoutFailed: (state, action: PayloadAction<string>) => {
      state.phase = 'failed';
      state.error = action.payload;
    },

    checkoutFinished: (state, action: PayloadAction<'completed' | 'rejected'>) => ({
      ...initialState,
      outcome: action.payload,
      merchantName: state.merchantName,
      receiptCode: state.orders[0]?.receiptCode,
    }),

    /** The home card's dismiss: only for an order the restaurant has answered. */
    activeOrderDismissed: state => (state.phase === 'idle' ? initialState : state),

    checkoutCleared: () => initialState,
  },
});

export const {
  checkoutStarted,
  orderPlaced,
  deliverySaved,
  hubEventReceived,
  paymentDone,
  statusDone,
  phaseChanged,
  checkoutFailed,
  checkoutFinished,
  checkoutCleared,
  activeOrderDismissed,
} = checkoutSlice.actions;
export const checkoutReducer = checkoutSlice.reducer;

export const selectCheckout = (state: { checkout: CheckoutState }) => state.checkout;

const NO_PROMOTIONS: PromotionMap = {};
/** A checkout persisted before promotions existed has none. */
export const selectCheckoutPromotions = (state: { checkout: CheckoutState }): PromotionMap =>
  state.checkout.promotions ?? NO_PROMOTIONS;
