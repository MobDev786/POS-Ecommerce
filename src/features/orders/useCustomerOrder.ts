import { useAppSelector } from '../../store/hooks';
import { selectSession } from '../auth/authSlice';
import { ordersApi, useGetCustomerOrdersQuery } from './api/ordersApi';
import { sameOrderKey, type CustomerOrder } from './customerOrder';
import { orderDetailView } from './orderProgress';
import { useOrdersFeed } from './useOrdersFeed';

/**
 * One of My orders by its key, from the list the Orders tab loaded (or an
 * older page it loaded as it scrolled), kept live by the order hubs while the
 * screen is open.
 */
export function useCustomerOrder(orderKey: string): {
  order: CustomerOrder | undefined;
  view: 'order' | 'loading' | 'missing';
} {
  const session = useAppSelector(selectSession);
  const { firstPageOrder, loaded, refetch } = useGetCustomerOrdersQuery(undefined, {
    skip: !session,
    selectFromResult: ({ data, isSuccess, isError }) => ({
      firstPageOrder: data?.find(candidate => sameOrderKey(candidate.key, orderKey)),
      // Without a session there is no list to wait for.
      loaded: isSuccess || isError || !session,
    }),
  });
  useOrdersFeed(Boolean(session), refetch);
  const olderOrder = useAppSelector(state =>
    ordersApi.endpoints.getOlderCustomerOrders
      .select(2)(state)
      .data?.orders.find(candidate => sameOrderKey(candidate.key, orderKey)),
  );
  const order = firstPageOrder ?? olderOrder;
  return { order, view: orderDetailView({ found: Boolean(order), loaded }) };
}
