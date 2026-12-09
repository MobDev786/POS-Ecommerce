import { validateAddress, type AddressError, type DeliveryAddress } from '../addresses/addressRules';

export type DeliveryOrderStop =
  | { kind: 'add-address' }
  | { kind: 'fix-address'; error: AddressError }
  | { kind: 'sign-in' };

/**
 * What a delivery order still needs before Place order can go ahead. A guest
 * shops and adds an address freely; signing in is asked for last, right
 * before the order is sent, and the address they added comes with them.
 */
export function deliveryOrderStop({
  address,
  signedIn,
}: {
  address: Pick<DeliveryAddress, 'addressLine1' | 'recipientPhone'> | undefined;
  signedIn: boolean;
}): DeliveryOrderStop | null {
  if (!address) {
    return { kind: 'add-address' };
  }
  const verdict = validateAddress(address);
  if (!verdict.ok) {
    return { kind: 'fix-address', error: verdict.error };
  }
  return signedIn ? null : { kind: 'sign-in' };
}
