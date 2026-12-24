import { apiSlice } from '../../../services/api';
import type { Category, DishCategory, HomeFeed } from '../../../types';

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

    /**
     * The "Categories" dish tiles (Storefront/GetDishCategories): one call for
     * both rows, kept ten minutes as on the web (the server caches it as long).
     */
    getDishCategories: builder.query<readonly DishCategory[], void>({
      query: () => ({ url: 'home/dish-categories' }),
      providesTags: ['HomeFeed'],
      keepUnusedDataFor: 600,
    }),

    /**
     * The category rail (Storefront/GetBusinessTypes), in the API's order.
     * The list rarely changes, so it is kept ten minutes, and Home and the
     * category page read the same cache entry: it is never fetched twice.
     */
    getBusinessTypes: builder.query<readonly Category[], void>({
      query: () => ({ url: 'home/business-types' }),
      keepUnusedDataFor: 600,
    }),
  }),
});

export const { useGetHomeFeedQuery, useGetDishCategoriesQuery, useGetBusinessTypesQuery } = homeApi;
