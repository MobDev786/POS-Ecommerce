import { validateAddress, type AddressError, type DeliveryAddress } from '../addresses/addressRules';

export type DeliveryOrderStop =
  | { kind: 'add-address' }
  | { kind: 'fix-address'; error: AddressError }
  | { kind: 'sign-in' };

/**
 * What a delivery order still needs before Place order can go ahead. A guest
 * shops and adds an address freely; signing in is asked for last, right
 * before the order is sent, and the address they added comes with them. An
 * address without a phone uses the account's number, so a phone is only
 * asked for when neither has one.
 */
export function deliveryOrderStop({
  address,
  signedIn,
  accountPhone,
}: {
  address: Pick<DeliveryAddress, 'addressLine1' | 'recipientPhone'> | undefined;
  signedIn: boolean;
  accountPhone?: string;
}): DeliveryOrderStop | null {
  if (!address) {
    return { kind: 'add-address' };
  }
  const verdict = validateAddress(address);
  if (!verdict.ok) {
    return { kind: 'fix-address', error: verdict.error };
  }
  if (!signedIn) {
    return { kind: 'sign-in' };
  }
  if (!address.recipientPhone.trim() && !accountPhone?.trim()) {
    return { kind: 'fix-address', error: 'phone-missing' };
  }
  return null;
}

type Contact = Pick<DeliveryAddress, 'recipientName' | 'recipientPhone'>;

/** The address as sent with an order: an empty name or phone is the account's. */
export function withAccountContact<T extends Contact>(
  address: T,
  user: { firstName: string; lastName: string; phone?: string } | null,
): T {
  if (!user) {
    return address;
  }
  return {
    ...address,
    recipientName: address.recipientName.trim() || `${user.firstName} ${user.lastName}`.trim(),
    recipientPhone: address.recipientPhone.trim() || user.phone?.trim() || '',
  };
}
