import { validateAddress, type AddressError, type DeliveryAddress } from '../addresses/addressRules';

export type DeliveryOrderStop =
  | { kind: 'add-address' }
  | { kind: 'fix-address'; error: AddressError }
  | { kind: 'sign-in' };

/**
 * What a delivery order still needs before Place order can go ahead. A guest
 * shops and adds an address freely; signing in is asked for last, right
 * before the order is sent, and the address they added comes with them. A
 * phone is never asked for here: an address without one uses the account's
 * contact when the order is sent (withAccountContact).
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
  if (!signedIn) {
    return { kind: 'sign-in' };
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

/** A message above Place order, and whether it is about the address or the order itself. */
export type OrderError = { message: string; about: 'address' | 'order' };

/**
 * The message to show above Place order. One that asked for an address goes
 * away by itself once a good address is there, so a customer who has just
 * added one isn't still told to add it.
 */
export function shownOrderError(
  error: OrderError | null,
  address: Pick<DeliveryAddress, 'addressLine1' | 'recipientPhone'> | undefined,
): string | null {
  if (!error) {
    return null;
  }
  if (error.about === 'address' && address && validateAddress(address).ok) {
    return null;
  }
  return error.message;
}
