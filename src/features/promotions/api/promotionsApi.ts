import { apiSlice } from '../../../services/api';
import type { PromotionsRequest, RawPromotion } from '../promotionEngine';

export const promotionsApi = apiSlice.injectEndpoints({
  endpoints: builder => ({
    /** GetEcommerceSalePromotionDetails for one outlet; active promotions only. */
    getPromotions: builder.query<RawPromotion[], PromotionsRequest>({
      query: body => ({ url: 'promotions/list', method: 'POST', body }),
    }),
  }),
});

export const { useGetPromotionsQuery } = promotionsApi;
