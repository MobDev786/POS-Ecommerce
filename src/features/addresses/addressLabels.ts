import type { IconName } from '../../components/ui/Icon';
import { t } from '../../i18n/setup';

/** The label options on the address form; Other takes a name of its own. */
export const ADDRESS_KINDS = ['home', 'work', 'apartment', 'other'] as const;
export type AddressKind = (typeof ADDRESS_KINDS)[number];
type BuiltInKind = Exclude<AddressKind, 'other'>;

const BUILT_IN: readonly BuiltInKind[] = ['home', 'work', 'apartment'];

/** Read when shown, so a built-in label follows the app language. */
const KIND_TEXT: Record<AddressKind, () => string> = {
  home: () => t('checkout.labelHome'),
  work: () => t('checkout.labelWork'),
  apartment: () => t('app.addresses.labelApartment'),
  other: () => t('checkout.labelOther'),
};

export const kindText = (kind: AddressKind): string => KIND_TEXT[kind]();

/**
 * Which option a saved label is. Built-in labels are saved as tokens
 * ("home"); labels typed before the options existed ("Home", or the word in
 * the language of the day) are matched too.
 */
export function labelKind(label: string): AddressKind | null {
  const word = label.trim().toLowerCase();
  if (!word) {
    return null;
  }
  return BUILT_IN.find(kind => word === kind || word === kindText(kind).toLowerCase()) ?? 'other';
}

/** What the form saves: the token for a built-in kind, the typed name for Other. */
export function labelForKind(kind: AddressKind | null, otherName: string): string {
  if (!kind) {
    return '';
  }
  return kind === 'other' ? otherName.trim() : kind;
}

/** The label as the customer reads it. */
export function addressLabelText(label: string): string {
  const kind = labelKind(label);
  if (!kind) {
    return t('app.addresses.address');
  }
  return kind === 'other' ? label.trim() : kindText(kind);
}

const KIND_ICON: Record<AddressKind, IconName> = {
  home: 'home',
  work: 'briefcase',
  apartment: 'building',
  other: 'pin',
};

export const labelIcon = (kind: AddressKind | null): IconName => (kind ? KIND_ICON[kind] : 'pin');

/** The Home header's "Deliver to": the chosen address's street, else its city, else the fallback. */
export function deliverToText(
  address: { addressLine1: string; city: string } | undefined,
  fallback: string,
): string {
  return address?.addressLine1.trim() || address?.city.trim() || fallback;
}
