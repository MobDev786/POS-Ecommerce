import { useCallback } from 'react';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { trimAddress, type DeliveryAddress } from './addressRules';
import {
  addressDeleted,
  addressSaved,
  defaultAddressChosen,
  selectAddresses,
  selectDefaultAddress,
} from './addressesSlice';

/**
 * The signed-in user's addresses. Screens use only this, so the device store
 * behind it can become a backend address API without touching them.
 */
export function useAddressBook() {
  const dispatch = useAppDispatch();
  const userId = useAppSelector(state => state.auth.session?.user.id);
  const addresses = useAppSelector(state => selectAddresses(state, userId));
  const defaultAddress = useAppSelector(state => selectDefaultAddress(state, userId));

  const save = useCallback(
    (address: DeliveryAddress) => {
      if (userId) {
        dispatch(addressSaved({ userId, address: trimAddress(address) }));
      }
    },
    [dispatch, userId],
  );
  const remove = useCallback(
    (id: string) => userId && dispatch(addressDeleted({ userId, id })),
    [dispatch, userId],
  );
  const choose = useCallback(
    (id: string) => userId && dispatch(defaultAddressChosen({ userId, id })),
    [dispatch, userId],
  );

  return { isSignedIn: Boolean(userId), addresses, defaultAddress, save, remove, choose };
}
