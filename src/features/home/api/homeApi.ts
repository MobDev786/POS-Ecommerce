import { apiSlice } from '../../../services/api';
import type { DishCategory, HomeFeed } from '../../../types';

/**
 * Home endpoints, injected into the root api slice. RTK Query generates the
 * hook, the cache entry, loading/error flags and de-duplication for us.
 */
export const homeApi = apiSlice.injectEndpoints({
  endpoints: builder => ({
    getHomeFeed: builder.query<HomeFeed, void>({
      query: () => ({ url: 'home/feed' }),
      providesTags: ['HomeFeed'],
    }),

    /** The "Categories" dish tiles (Storefront/GetDishCategories). */
    getDishCategories: builder.query<readonly DishCategory[], void>({
      query: () => ({ url: 'home/dish-categories' }),
      providesTags: ['HomeFeed'],
    }),
  }),
});

export const { useGetHomeFeedQuery, useGetDishCategoriesQuery } = homeApi;
