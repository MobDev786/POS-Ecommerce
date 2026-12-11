import { useCallback } from 'react';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { trimAddress, type DeliveryAddress } from './addressRules';
import {
  addressDeleted,
  addressSaved,
  defaultAddressChosen,
  GUEST_ADDRESS_OWNER,
  selectAddresses,
  selectDefaultAddress,
} from './addressesSlice';

/**
 * The customer's addresses: the signed-in user's, or a guest's kept on the
 * phone until they sign in (when they move to the account). Screens use only
 * this, so the device store behind it can become a backend address API
 * without touching them.
 */
export function useAddressBook() {
  const dispatch = useAppDispatch();
  const accountId = useAppSelector(state => state.auth.session?.user.id);
  const userId = accountId ?? GUEST_ADDRESS_OWNER;
  const addresses = useAppSelector(state => selectAddresses(state, userId));
  const defaultAddress = useAppSelector(state => selectDefaultAddress(state, userId));

  const save = useCallback(
    (address: DeliveryAddress) => {
      dispatch(addressSaved({ userId, address: trimAddress(address) }));
    },
    [dispatch, userId],
  );
  const remove = useCallback(
    (id: string) => dispatch(addressDeleted({ userId, id })),
    [dispatch, userId],
  );
  const choose = useCallback(
    (id: string) => dispatch(defaultAddressChosen({ userId, id })),
    [dispatch, userId],
  );

  return { isSignedIn: Boolean(accountId), addresses, defaultAddress, save, remove, choose };
}
