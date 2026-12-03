import { apiSlice } from '../../../services/api';
import type { MerchantId } from '../../../types';
import type { MenuSnapshot } from '../menuCheck';
import type { ValidateRequest } from '../preOrderChecks';

export type MenuCheckRequest = { merchantId: MerchantId };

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
  }),
});

export const { useMenuCheckMutation, useValidatePromotionsMutation } = checkoutApi;
