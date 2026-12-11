import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { DeliveryAddress } from './addressRules';
import { sessionStarted } from '../auth/authSlice';

/**
 * Where a guest's addresses live until they sign in. Signing in moves them to
 * the account, so the address added before checkout is the one ordered to.
 */
export const GUEST_ADDRESS_OWNER = 'guest';

/**
 * Each signed-in user's addresses, by user id, so a shared phone never shows
 * one person's addresses to another. Persisted; there is no address API yet.
 */
export type AddressesState = { byUser: Record<string, DeliveryAddress[]> };

const initialState: AddressesState = { byUser: {} };

/** Exactly one default whenever there are addresses. */
function settleDefault(list: DeliveryAddress[], preferredId?: string) {
  const defaultId =
    (preferredId && list.find(a => a.id === preferredId)?.id) ??
    list.find(a => a.isDefault)?.id ??
    list[0]?.id;
  for (const address of list) {
    address.isDefault = address.id === defaultId;
  }
}

const addressesSlice = createSlice({
  name: 'addresses',
  initialState,
  reducers: {
    /** Adds, or replaces the address with the same id. */
    addressSaved: (state, action: PayloadAction<{ userId: string; address: DeliveryAddress }>) => {
      const { userId, address } = action.payload;
      const list = (state.byUser[userId] ??= []);
      const index = list.findIndex(a => a.id === address.id);
      if (index >= 0) {
        list[index] = { ...address, isDefault: list[index].isDefault };
      } else {
        list.push({ ...address, isDefault: false });
      }
      settleDefault(list, address.isDefault ? address.id : undefined);
    },

    addressDeleted: (state, action: PayloadAction<{ userId: string; id: string }>) => {
      const { userId, id } = action.payload;
      const list = (state.byUser[userId] ?? []).filter(a => a.id !== id);
      settleDefault(list);
      state.byUser[userId] = list;
    },

    defaultAddressChosen: (state, action: PayloadAction<{ userId: string; id: string }>) => {
      const list = state.byUser[action.payload.userId];
      if (list) {
        settleDefault(list, action.payload.id);
      }
    },
  },
  extraReducers: builder => {
    builder.addCase(sessionStarted, (state, action) => {
      const guest = state.byUser[GUEST_ADDRESS_OWNER];
      if (!guest?.length) {
        return;
      }
      const userId = action.payload.user.id;
      const list = (state.byUser[userId] ??= []);
      const chosen = guest.find(a => a.isDefault)?.id;
      for (const address of guest) {
        const index = list.findIndex(a => a.id === address.id);
        if (index >= 0) {
          list[index] = address;
        } else {
          list.push(address);
        }
      }
      // The address picked as a guest is the one this order goes to.
      settleDefault(list, chosen);
      delete state.byUser[GUEST_ADDRESS_OWNER];
    });
  },
});

export const { addressSaved, addressDeleted, defaultAddressChosen } = addressesSlice.actions;
export const addressesReducer = addressesSlice.reducer;

type RootSlice = { addresses: AddressesState };

const NONE: DeliveryAddress[] = [];

export const selectAddresses = (state: RootSlice, userId: string | undefined) =>
  (userId && state.addresses.byUser[userId]) || NONE;

export const selectDefaultAddress = (state: RootSlice, userId: string | undefined) =>
  selectAddresses(state, userId).find(a => a.isDefault);
