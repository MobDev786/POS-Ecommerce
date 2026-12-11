import { useCallback, useMemo } from 'react';

import { useAppDispatch, useAppSelector } from '../../store/hooks';
import {
  favouriteId,
  favouriteToggled,
  GUEST_FAVOURITES_OWNER,
  selectFavourites,
  type FavouriteEntry,
  type FavouriteType,
} from './favouritesSlice';

/**
 * The customer's favourite stores and brands: the signed-in user's, or a
 * guest's kept on the phone until they sign in. Screens use only this, so the
 * phone store behind it can become a favourites API without touching them.
 */
export function useFavourites() {
  const dispatch = useAppDispatch();
  const accountId = useAppSelector(state => state.auth.session?.user.id);
  const userId = accountId ?? GUEST_FAVOURITES_OWNER;
  const favourites = useAppSelector(state => selectFavourites(state, userId));

  const saved = useMemo(() => new Set(favourites.map(e => `${e.type}:${favouriteId(e)}`)), [favourites]);

  const isFavourite = useCallback((type: FavouriteType, id: string) => saved.has(`${type}:${id}`), [saved]);

  const toggle = useCallback(
    (entry: FavouriteEntry) => dispatch(favouriteToggled({ userId, entry })),
    [dispatch, userId],
  );

  return { favourites, isFavourite, toggle };
}
