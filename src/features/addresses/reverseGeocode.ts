import type { DeliveryAddress } from './addressRules';

type NominatimAddress = {
  house_number?: string;
  road?: string;
  suburb?: string;
  neighbourhood?: string;
  state?: string;
  city?: string;
  town?: string;
  village?: string;
  postcode?: string;
};

export type AddressFields = Pick<DeliveryAddress, 'addressLine1' | 'addressLine2' | 'city' | 'postalCode'>;

const join = (parts: (string | undefined)[], separator: string) =>
  parts.filter(part => part && part.trim()).join(separator);

/** OpenStreetMap's reverse lookup, mapped onto the form as the web maps it. */
export function mapNominatim(json: { address?: NominatimAddress }): AddressFields {
  const a = json.address ?? {};
  return {
    addressLine1: join([a.house_number, a.road], ' '),
    addressLine2: join([a.suburb ?? a.neighbourhood, a.state], ', '),
    city: a.city ?? a.town ?? a.village ?? '',
    postalCode: a.postcode ?? '',
  };
}
