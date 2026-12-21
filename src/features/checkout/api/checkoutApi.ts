import { apiSlice } from '../../../services/api';
import type { MerchantId } from '../../../types';
import type { OrderRef } from '../../../services/remote/mappers/orderCalls';
import type { BasketLine } from '../../basket/basketSlice';
import type { MenuSnapshot } from '../menuCheck';
import type { PromotionMap } from '../../promotions/promotionEngine';
import type { ValidateRequest } from '../preOrderChecks';

export type MenuCheckRequest = { merchantId: MerchantId };

export type PlaceSaleRequest = {
  siteHash: string;
  outletId: number;
  lines: readonly BasketLine[];
  discounts?: PromotionMap;
};
export type PlaceTransitRequest = PlaceSaleRequest & {
  promoCodeIDs: string[];
  orderType: 'Pickup' | 'Delivery';
};
/** A transit order the store has: its id, and the sale's figures (euros). */
export type PlacedTransit = {
  transitOrderId: number;
  outletEnc: string;
  total: number;
  subtotal: number;
  tax: number;
  discount: number;
};
/** SaveDelivery for the sale the POS created: the body kept at Place order, and that sale. */
export type SaveDeliveryRequest = {
  salesOrderID: string;
  delivery: Record<string, unknown>;
};
export type PaymentRequest = { siteHash: string; salesOrderID: string; total: number };
export type StatusRequest = {
  siteHash: string;
  order: OrderRef;
  statusId: number;
  promotions?: { ids: string[]; savings: number };
};

/**
 * Checkout endpoints. Mutations, so every order reads a fresh menu rather
 * than a cached one.
 */
export const checkoutApi = apiSlice.injectEndpoints({
  endpoints: builder => ({
    /** The basket's store, read again in full: prices, what's sold, opening hours. */
    menuCheck: builder.mutation<MenuSnapshot, MenuCheckRequest>({
      query: body => ({ url: 'checkout/menu-check', method: 'POST', body }),
    }),

    /** ValidateEcommercePromotions; fails with the backend's reason. */
    validatePromotions: builder.mutation<{ valid: true }, ValidateRequest>({
      query: body => ({ url: 'checkout/validate', method: 'POST', body }),
    }),

    /** PlaceTransitOrder: the order waits in the store's transit tables until the POS answers. */
    placeTransitOrder: builder.mutation<PlacedTransit, PlaceTransitRequest>({
      query: body => ({ url: 'orders/transit', method: 'POST', body }),
    }),

    /** SaveDelivery. Never fails the order: `saved: false` carries a warning. */
    saveDelivery: builder.mutation<{ saved: boolean; message?: string }, SaveDeliveryRequest>({
      query: body => ({ url: 'orders/delivery', method: 'POST', body }),
    }),

    addPayment: builder.mutation<{ ok: true }, PaymentRequest>({
      query: body => ({ url: 'orders/payment', method: 'POST', body }),
    }),

    postStatus: builder.mutation<{ ok: true }, StatusRequest>({
      query: body => ({ url: 'orders/status', method: 'POST', body }),
    }),
  }),
});

export const {
  useMenuCheckMutation,
  useValidatePromotionsMutation,
  usePlaceTransitOrderMutation,
  useSaveDeliveryMutation,
  useAddPaymentMutation,
  usePostStatusMutation,
} = checkoutApi;
