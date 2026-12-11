import { createSlice, type Draft, type PayloadAction } from '@reduxjs/toolkit';

import { sessionStarted } from '../auth/authSlice';
import type { Chain, Merchant } from '../../types';

/** Where a guest's favourites live until they sign in, when they move to the account. */
export const GUEST_FAVOURITES_OWNER = 'guest';

/**
 * A store or a brand the customer hearted. A copy of what the card needs is
 * kept with it, so the Favourites list draws straight away, even offline.
 */
export type FavouriteEntry = { type: 'store'; merchant: Merchant } | { type: 'chain'; chain: Chain };
export type FavouriteType = FavouriteEntry['type'];

/**
 * Each person's favourites, by user id, newest first, so a shared phone never
 * shows one person's to another. Persisted on the phone; there is no
 * favourites API yet.
 */
export type FavouritesState = { byUser: Record<string, FavouriteEntry[]> };

const initialState: FavouritesState = { byUser: {} };

export const favouriteId = (entry: FavouriteEntry): string =>
  entry.type === 'store' ? entry.merchant.id : entry.chain.id;

const sameEntry = (a: FavouriteEntry, type: FavouriteType, id: string) => a.type === type && favouriteId(a) === id;

const favouritesSlice = createSlice({
  name: 'favourites',
  initialState,
  reducers: {
    /** Saves the store or brand, or forgets it if it was already saved. */
    favouriteToggled: (state, action: PayloadAction<{ userId: string; entry: FavouriteEntry }>) => {
      const { userId, entry } = action.payload;
      const list = (state.byUser[userId] ??= []);
      const index = list.findIndex(e => sameEntry(e, entry.type, favouriteId(entry)));
      if (index >= 0) {
        list.splice(index, 1);
      } else {
        list.unshift(entry as Draft<FavouriteEntry>);
      }
    },
  },
  extraReducers: builder => {
    builder.addCase(sessionStarted, (state, action) => {
      const guest = state.byUser[GUEST_FAVOURITES_OWNER];
      if (!guest?.length) {
        return;
      }
      const list = (state.byUser[action.payload.user.id] ??= []);
      const fresh = guest.filter(g => !list.some(e => sameEntry(e, g.type, favouriteId(g))));
      list.unshift(...fresh);
      delete state.byUser[GUEST_FAVOURITES_OWNER];
    });
  },
});

export const { favouriteToggled } = favouritesSlice.actions;
export const favouritesReducer = favouritesSlice.reducer;

type RootSlice = { favourites: FavouritesState };

const NONE: FavouriteEntry[] = [];

export const selectFavourites = (state: RootSlice, userId: string | undefined) =>
  (userId && state.favourites.byUser[userId]) || NONE;

export const selectIsFavourite = (state: RootSlice, userId: string | undefined, type: FavouriteType, id: string) =>
  selectFavourites(state, userId).some(e => sameEntry(e, type, id));
