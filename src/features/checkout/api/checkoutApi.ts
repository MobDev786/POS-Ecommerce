import { apiSlice } from '../../../services/api';
import type { MerchantId } from '../../../types';
import type { OrderRef } from '../../../services/remote/mappers/orderCalls';
import type { BasketLine } from '../../basket/basketSlice';
import type { DeliveryAddress } from '../../addresses/addressRules';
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
/**
 * A placed store order: what payment and status need, and the sale's figures
 * the order in progress keeps. All amounts in euros, as the sale payload.
 */
export type PlacedSale = OrderRef & {
  orderId: number;
  receiptCode: string;
  subtotal: number;
  tax: number;
  discount: number;
};
export type SaveDeliveryRequest = {
  salesOrderID: string;
  outletEnc: string;
  siteHash: string;
  address: DeliveryAddress;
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

    /** PostMainSale, then PostMainSaleHelper. */
    placeSale: builder.mutation<PlacedSale, PlaceSaleRequest>({
      query: body => ({ url: 'orders/sale', method: 'POST', body }),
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
  usePlaceSaleMutation,
  useSaveDeliveryMutation,
  useAddPaymentMutation,
  usePostStatusMutation,
} = checkoutApi;
