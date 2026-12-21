import AsyncStorage from '@react-native-async-storage/async-storage';
import { combineReducers, configureStore } from '@reduxjs/toolkit';
import { setupListeners } from '@reduxjs/toolkit/query';
import {
  FLUSH,
  PAUSE,
  PERSIST,
  PURGE,
  REGISTER,
  REHYDRATE,
  persistReducer,
  persistStore,
} from 'redux-persist';
import { apiSlice } from '../services/api';
import { addressesReducer } from '../features/addresses/addressesSlice';
import { authReducer } from '../features/auth/authSlice';
import { basketReducer } from '../features/basket/basketSlice';
import { favouritesReducer } from '../features/favourites/favouritesSlice';
import { migrateReservations, reservationsReducer } from '../features/reservations/reservationsSlice';
import { dineInReducer } from '../features/dineIn/dineInSlice';
import { ordersInProgressReducer } from '../features/ordersInProgress/ordersInProgressSlice';
import { networkReducer } from '../features/network/networkSlice';
import { listenToConnection } from '../features/network/connection';
import { migrateRoot } from './migrations';
import { sessionReset } from './sessionReset';

const rootReducer = combineReducers({
  [apiSlice.reducerPath]: apiSlice.reducer,
  auth: authReducer,
  addresses: addressesReducer,
  basket: basketReducer,
  favourites: favouritesReducer,
  ordersInProgress: ordersInProgressReducer,
  // This launch only: whether Buzztill can be reached right now.
  network: networkReducer,
  // Persisted on its own so the table and waiter-call cooldowns survive a restart; a pending link
  // is for this launch only. The root whitelist below leaves it alone.
  // A reservation waiting for the restaurant survives a restart, so reopening
  // the app catches up on the answer; the answer itself is for this launch.
  reservations: persistReducer(
    {
      key: 'buzztill-reservations',
      storage: AsyncStorage,
      whitelist: ['waiting'],
      // The version that kept a single `pending` request: it joins the list.
      version: 1,
      migrate: state => Promise.resolve(migrateReservations(state as never)),
    },
    reservationsReducer,
  ),
  dineIn: persistReducer(
    { key: 'buzztill-dine-in', storage: AsyncStorage, whitelist: ['table', 'waiterCalls'] },
    dineInReducer,
  ),
});

/**
 * Only client-owned state is persisted. Server data lives in the RTK Query
 * cache and is re-fetched on launch, so it can never go stale on disk.
 *
 * `auth.isRestored` is deliberately left out of what comes back: it describes
 * this launch, not the last one, and must start false so the splash holds
 * until rehydration finishes.
 */
const persistedReducer = persistReducer(
  {
    key: 'buzztill-root',
    version: 2,
    storage: AsyncStorage,
    // A checkout saved before orders in progress is carried over by migrateRoot.
    whitelist: ['basket', 'auth', 'addresses', 'favourites', 'ordersInProgress'],
    // v2: basket lines gain their store; an old checkout becomes orders in
    // progress. Idempotent, so it runs on every load.
    migrate: state => Promise.resolve(migrateRoot(state as never)),
  },
  rootReducer,
);

export const store = configureStore({
  reducer: persistedReducer,
  middleware: getDefaultMiddleware =>
    getDefaultMiddleware({
      serializableCheck: {
        ignoredActions: [FLUSH, REHYDRATE, PAUSE, PERSIST, PURGE, REGISTER],
      },
    })
      .prepend(sessionReset.middleware)
      .concat(apiSlice.middleware),
});

/**
 * Enables refetchOnReconnect: React Native has no browser online events, so
 * the phone's connection comes from NetInfo (see connection.ts).
 */
setupListeners(store.dispatch, listenToConnection);

export const persistor = persistStore(store);

export type RootState = ReturnType<typeof rootReducer>;
export type AppStore = typeof store;
export type AppDispatch = typeof store.dispatch;
