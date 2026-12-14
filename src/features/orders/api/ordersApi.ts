import { apiSlice } from '../../../services/api';
import type { MerchantId, Order, OrderId } from '../../../types';
import type { BasketLine } from '../../basket/basketSlice';
import type { CustomerOrder, CustomerOrderPage } from '../customerOrder';
import { appendOrderPage } from '../orderPages';

export type PlaceOrderRequest = {
  merchantId: MerchantId;
  merchantName: string;
  merchantImageUrl: string;
  lines: readonly BasketLine[];
};

export const ordersApi = apiSlice.injectEndpoints({
  endpoints: builder => ({
    getOrders: builder.query<readonly Order[], void>({
      query: () => ({ url: 'orders' }),
      providesTags: ['Order'],
    }),

    /**
     * My orders' first page, from the backend's sales log; needs a signed-in
     * customer. Live updates, the Account badge and the order runner use it.
     */
    getCustomerOrders: builder.query<CustomerOrder[], void>({
      query: () => ({ url: 'orders/history', params: { page: 1 } }),
      transformResponse: (page: CustomerOrderPage) => page.orders,
      providesTags: ['Order'],
    }),

    /**
     * My orders from page 2 on, kept as one growing list (one cache entry,
     * whatever the page): scrolling to the end asks for the next page.
     * Page 2 starts the list again.
     */
    getOlderCustomerOrders: builder.query<CustomerOrderPage, number>({
      query: page => ({ url: 'orders/history', params: { page } }),
      serializeQueryArgs: ({ endpointName }) => endpointName,
      merge: (current, next) => appendOrderPage(current, next),
      forceRefetch: ({ currentArg, previousArg }) => currentArg !== previousArg,
    }),

    getOrder: builder.query<Order, OrderId>({
      query: id => ({ url: `orders/${id}` }),
      providesTags: (_result, _error, id) => [{ type: 'Order', id }],
    }),

    placeOrder: builder.mutation<Order, PlaceOrderRequest>({
      query: body => ({ url: 'orders/place', method: 'POST', body }),
      // A new order makes the history list stale.
      invalidatesTags: ['Order'],
    }),
  }),
});

export const {
  useGetOrdersQuery,
  useGetCustomerOrdersQuery,
  useGetOlderCustomerOrdersQuery,
  useGetOrderQuery,
  usePlaceOrderMutation,
} = ordersApi;
