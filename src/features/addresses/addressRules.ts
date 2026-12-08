import { t } from '../../i18n/setup';

/**
 * A delivery address, in the web app's shape plus a local id and a default
 * flag. Kept on the phone; the backend only sees it per order (SaveDelivery).
 */
export type DeliveryAddress = {
  id: string;
  /** Shown to the customer only ("Home"); never sent. */
  label: string;
  recipientName: string;
  /** The number the rider calls — it belongs to the address, not the account. */
  recipientPhone: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  postalCode: string;
  /** Sent as the order's deliveryNotes. */
  notes: string;
  latitude: number | null;
  longitude: number | null;
  isDefault: boolean;
};

export type AddressError = 'address-missing' | 'phone-missing' | 'phone-invalid';

const PHONE_PATTERN = /^\+?[\d\s\-().]+$/;

/** The web's rules: a street line, and a phone of 7 to 15 digits. */
export function validateAddress(
  address: Pick<DeliveryAddress, 'addressLine1' | 'recipientPhone'>,
): { ok: true } | { ok: false; error: AddressError } {
  if (!address.addressLine1.trim()) {
    return { ok: false, error: 'address-missing' };
  }
  const phone = address.recipientPhone.trim();
  if (!phone) {
    return { ok: false, error: 'phone-missing' };
  }
  const digits = phone.replace(/\D/g, '').length;
  if (!PHONE_PATTERN.test(phone) || digits < 7 || digits > 15) {
    return { ok: false, error: 'phone-invalid' };
  }
  return { ok: true };
}

const TEXT_FIELDS = [
  'label',
  'recipientName',
  'recipientPhone',
  'addressLine1',
  'addressLine2',
  'city',
  'postalCode',
  'notes',
] as const;

/** Saving trims every text field, as the web does. */
export function trimAddress(address: DeliveryAddress): DeliveryAddress {
  const trimmed = { ...address };
  for (const field of TEXT_FIELDS) {
    trimmed[field] = address[field].trim();
  }
  return trimmed;
}

/** One line for lists and the basket: "12 Triq il-Kbira, Sliema". */
export const addressSummary = (address: Pick<DeliveryAddress, 'addressLine1' | 'addressLine2' | 'city'>) =>
  [address.addressLine1, address.addressLine2, address.city].filter(part => part.trim()).join(', ');

/** Read when shown, so the message follows the language. */
export const ADDRESS_ERROR_TEXT: Readonly<Record<AddressError, string>> = {
  get 'address-missing'() {
    return t('app.addresses.addressMissing');
  },
  get 'phone-missing'() {
    return t('app.addresses.phoneMissing');
  },
  get 'phone-invalid'() {
    return t('app.addresses.phoneInvalid');
  },
};

/** The first address is labelled Home, in whichever language it was saved. */
export const isHomeLabel = (label: string): boolean =>
  ['home', t('checkout.labelHome').toLowerCase()].includes(label.trim().toLowerCase());
