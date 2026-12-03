import { apiSlice } from '../../../services/api';
import type { ResolvedRestaurant } from '../../../services/remote/mappers/dineIn';
import type { TableLink } from '../tableLink';

/**
 * Dine-in endpoints. Like every feature api, these name app-level resources;
 * the gateway (live) or the mock handlers decide how they are answered.
 */
export const dineInApi = apiSlice.injectEndpoints({
  endpoints: builder => ({
    /** Step A: which restaurant and branch a table link means. */
    resolveTableLink: builder.query<ResolvedRestaurant, TableLink>({
      query: link => ({ url: 'dine-in/resolve', method: 'POST', body: { link } }),
    }),
  }),
});

export const { useResolveTableLinkQuery } = dineInApi;
