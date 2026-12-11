import { sessionStarted } from '../src/features/auth/authSlice';
import {
  favouriteToggled,
  favouritesReducer,
  GUEST_FAVOURITES_OWNER,
  selectFavourites,
  selectIsFavourite,
  type FavouriteEntry,
  type FavouritesState,
} from '../src/features/favourites/favouritesSlice';
import type { Chain, ChainId, Merchant, MerchantId } from '../src/types';

const merchant = (id: string, name = `Store ${id}`): Merchant => ({
  id: id as MerchantId,
  kind: 'restaurant',
  name,
  tagline: '',
  imageUrl: '',
  rating: 4.5,
  deliveryFee: 0,
  deliveryMinMinutes: 20,
  deliveryMaxMinutes: 30,
  minOrder: 0,
  isOpen: true,
  tags: [],
});

const chain = (id: string): Chain => ({ id: id as ChainId, name: `Chain ${id}`, logoUrl: '', locationCount: 3 });

const store = (id: string): FavouriteEntry => ({ type: 'store', merchant: merchant(id) });
const brand = (id: string): FavouriteEntry => ({ type: 'chain', chain: chain(id) });

const toggle = (state: FavouritesState | undefined, userId: string, entry: FavouriteEntry) =>
  favouritesReducer(state, favouriteToggled({ userId, entry }));

const root = (favourites: FavouritesState) => ({ favourites });

describe('favourites', () => {
  it('saves a store on the first tap and forgets it on the second', () => {
    const saved = toggle(undefined, 'u1', store('1'));
    expect(selectIsFavourite(root(saved), 'u1', 'store', '1')).toBe(true);

    const removed = toggle(saved, 'u1', store('1'));
    expect(selectIsFavourite(root(removed), 'u1', 'store', '1')).toBe(false);
    expect(selectFavourites(root(removed), 'u1')).toEqual([]);
  });

  it('lists the newest favourite first', () => {
    let state = toggle(undefined, 'u1', store('1'));
    state = toggle(state, 'u1', store('2'));
    expect(selectFavourites(root(state), 'u1').map(e => (e.type === 'store' ? e.merchant.id : e.chain.id))).toEqual([
      '2',
      '1',
    ]);
  });

  it('keeps a store and a brand with the same id apart', () => {
    const state = toggle(undefined, 'u1', store('7'));
    expect(selectIsFavourite(root(state), 'u1', 'chain', '7')).toBe(false);
    const both = toggle(state, 'u1', brand('7'));
    expect(selectFavourites(root(both), 'u1')).toHaveLength(2);
  });

  it("never shows one person's favourites to another on a shared phone", () => {
    const state = toggle(undefined, 'u1', store('1'));
    expect(selectIsFavourite(root(state), 'u2', 'store', '1')).toBe(false);
    expect(selectFavourites(root(state), undefined)).toEqual([]);
  });

  it("moves a guest's favourites to the account on sign-in, without doubling any", () => {
    let state = toggle(undefined, 'u1', store('1'));
    state = toggle(state, GUEST_FAVOURITES_OWNER, store('1'));
    state = toggle(state, GUEST_FAVOURITES_OWNER, brand('9'));

    state = favouritesReducer(
      state,
      sessionStarted({ accessToken: 't', user: { id: 'u1', firstName: 'Sam', lastName: 'B', email: 'sam@example.com' } }),
    );

    expect(selectFavourites(root(state), 'u1')).toHaveLength(2);
    expect(selectIsFavourite(root(state), 'u1', 'chain', '9')).toBe(true);
    expect(selectFavourites(root(state), GUEST_FAVOURITES_OWNER)).toEqual([]);
  });
});
