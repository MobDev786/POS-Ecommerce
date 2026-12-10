import type { DeliveryAddress } from './addressRules';

export type NominatimAddress = {
  house_number?: string;
  road?: string;
  pedestrian?: string;
  residential?: string;
  footway?: string;
  building?: string;
  neighbourhood?: string;
  suburb?: string;
  quarter?: string;
  city_district?: string;
  hamlet?: string;
  state?: string;
  city?: string;
  town?: string;
  village?: string;
  municipality?: string;
  county?: string;
  state_district?: string;
  postcode?: string;
};

export type NominatimResult = { name?: string; address?: NominatimAddress };

export type AddressFields = Pick<DeliveryAddress, 'addressLine1' | 'addressLine2' | 'city' | 'postalCode'>;

const join = (parts: (string | undefined)[], separator: string) =>
  parts.filter(part => part && part.trim()).join(separator);

/** The first value that has something in it. */
const first = (...values: (string | undefined)[]) => values.find(value => value && value.trim()) ?? '';

const streetOf = (a: NominatimAddress) =>
  join([a.house_number, first(a.road, a.pedestrian, a.residential, a.footway)], ' ');

/**
 * OpenStreetMap's reverse lookup, mapped onto the form as the web maps it.
 * An empty field means "not found": the form keeps what was typed there.
 */
export function mapNominatim(json: NominatimResult): AddressFields {
  const a = json.address ?? {};
  const area = first(a.neighbourhood, a.suburb, a.quarter, a.city_district, a.hamlet);
  return {
    addressLine1: first(streetOf(a), a.building),
    addressLine2: join([area, a.state], ', '),
    city: first(a.city, a.town, a.village, a.municipality, a.county, a.state_district),
    postalCode: first(a.postcode),
  };
}

/** Whether the lookup placed a street (or a named building), as the web checks before asking for one. */
export function hasStreet(json: NominatimResult): boolean {
  const a = json.address ?? {};
  return !!first(a.house_number, a.road, a.pedestrian, a.residential, a.footway, a.building, json.name);
}
