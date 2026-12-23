import { combineReducers, configureStore } from '@reduxjs/toolkit';

import { authReducer, sessionStarted, signedOut } from '../src/features/auth/authSlice';
import { ordersApi } from '../src/features/orders/api/ordersApi';
import type { CustomerOrder } from '../src/features/orders/customerOrder';
import { apiSlice } from '../src/services/api';
import { sessionReset } from '../src/store/sessionReset';
import { offlineCache } from '../src/services/api/offlineStore';

const makeStore = () =>
  configureStore({
    reducer: combineReducers({ [apiSlice.reducerPath]: apiSlice.reducer, auth: authReducer }),
    middleware: getDefault =>
      getDefault({ serializableCheck: false }).prepend(sessionReset.middleware).concat(apiSlice.middleware),
  });

const someoneElsesOrders = { orders: [{ key: 'h#1', receiptCode: 'A1' } as CustomerOrder], page: 1, hasMore: false, totalRecords: 1 };

const cachedOrders = (store: ReturnType<typeof makeStore>) =>
  ordersApi.endpoints.getCustomerOrders.select(undefined)(store.getState() as never).data;

describe('sessionReset', () => {
  it.each([
    ['signing out', signedOut()],
    ['signing in', sessionStarted({ accessToken: 't', user: { id: 'b', firstName: 'B', lastName: '', email: '' } })],
  ])("drops the last customer's orders on %s", async (_, action) => {
    const store = makeStore();
    await store.dispatch(ordersApi.util.upsertQueryData('getCustomerOrders', undefined, someoneElsesOrders));
    expect(cachedOrders(store)).toEqual(someoneElsesOrders);

    store.dispatch(action);

    expect(cachedOrders(store)).toBeUndefined();
  });

  it.each([
    ['signing out', signedOut()],
    ['signing in', sessionStarted({ accessToken: 't', user: { id: 'b', firstName: 'B', lastName: '', email: '' } })],
  ])("drops the last customer's order history saved for offline use on %s", async (_, action) => {
    const history = { url: 'orders/history', params: { page: 1 } };
    await offlineCache.save(history, someoneElsesOrders);
    await offlineCache.save({ url: 'home/feed' }, { rails: [] });

    makeStore().dispatch(action);

    expect(await offlineCache.read(history)).toBeUndefined();
    expect(await offlineCache.read({ url: 'home/feed' })).toEqual({ rails: [] });
  });
});
