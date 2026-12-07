import { apiSlice } from '../../../services/api';
import type { PromotionsRequest, RawPromotion, StoresPromotionsRequest } from '../promotionEngine';

export const promotionsApi = apiSlice.injectEndpoints({
  endpoints: builder => ({
    /** GetEcommerceSalePromotionDetails for one outlet; active promotions only. */
    getPromotions: builder.query<RawPromotion[], PromotionsRequest>({
      query: body => ({ url: 'promotions/list', method: 'POST', body }),
    }),

    /** Every store in the basket, as the web loads them at checkout. Keyed by merchant id. */
    getStoresPromotions: builder.query<Record<string, RawPromotion[]>, StoresPromotionsRequest>({
      query: body => ({ url: 'promotions/for-stores', method: 'POST', body }),
    }),
  }),
});

export const { useGetPromotionsQuery, useGetStoresPromotionsQuery } = promotionsApi;
