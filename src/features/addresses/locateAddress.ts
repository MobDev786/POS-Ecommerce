import {
  getPosition,
  requestPreciseLocation,
  type LocationGrant,
  type PositionResult,
} from '../../services/location/currentPosition';
import { hasStreet, mapNominatim, type AddressFields, type NominatimResult } from './reverseGeocode';

export type Coordinates = { latitude: number; longitude: number };

/** How the street lookup went: filled, no street at that spot, or no answer. */
export type LookupResult = 'ok' | 'no-street' | 'failed';

export type LocatedAddress = Coordinates & { lookup: LookupResult; fields: AddressFields | null };

/**
 * Why there is no position: refused this time, refused for good (only the
 * phone's settings can undo it), location switched off, no fix in time, or
 * no fix with only approximate location allowed.
 */
export type LocateFailure = 'denied' | 'blocked' | 'off' | 'timeout' | 'imprecise';

export type LocateDeps = {
  permission: () => Promise<LocationGrant>;
  position: (maxAgeMs: number) => Promise<PositionResult>;
  fetch: (url: string, init?: RequestInit) => Promise<Response>;
  lookupTimeoutMs: number;
};

/** Nominatim asks native apps to name themselves; the app's name and version only, nothing about the user. */
const USER_AGENT = 'Buzztill-Mobile/1.0';

const PHONE: LocateDeps = {
  permission: requestPreciseLocation,
  position: maxAgeMs => getPosition(maxAgeMs),
  fetch: (url, init) => fetch(url, init),
  lookupTimeoutMs: 10000,
};

async function lookUp(
  { latitude, longitude }: Coordinates,
  deps: LocateDeps,
): Promise<{ lookup: LookupResult; fields: AddressFields | null }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), deps.lookupTimeoutMs);
  try {
    const response = await deps.fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}&zoom=18&addressdetails=1`,
      { headers: { Accept: 'application/json', 'User-Agent': USER_AGENT }, signal: controller.signal },
    );
    if (!response.ok) {
      return { lookup: 'failed', fields: null };
    }
    const json = (await response.json()) as NominatimResult;
    return { lookup: hasStreet(json) ? 'ok' : 'no-street', fields: mapNominatim(json) };
  } catch {
    return { lookup: 'failed', fields: null };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * "Use my location", as the web does it: one fresh reading (precise, then
 * Wi-Fi/cell), then one street lookup. `onCoordinates` gets the position
 * before the lookup starts, so the form keeps it whatever the lookup does.
 */
export async function locateAddress(
  deps: LocateDeps = PHONE,
  onCoordinates?: (coordinates: Coordinates) => void,
): Promise<LocatedAddress | LocateFailure> {
  const grant = await deps.permission();
  if (grant === 'denied' || grant === 'blocked') {
    return grant;
  }

  const position = await deps.position(0);
  if (!position.ok) {
    // Refused by the phone itself after the ask (iOS asks here): settings only.
    if (position.reason === 'denied') {
      return 'blocked';
    }
    return grant === 'approximate' ? 'imprecise' : position.reason;
  }

  const coordinates = { latitude: position.fix.coords.latitude, longitude: position.fix.coords.longitude };
  onCoordinates?.(coordinates);
  return { ...coordinates, ...(await lookUp(coordinates, deps)) };
}

export type LocateCardState = 'idle' | 'locating' | 'found';

/** What the form's location card shows: a lookup running, a spot saved, or neither. */
export const locateCardState = (locating: boolean, latitude: number | null): LocateCardState =>
  locating ? 'locating' : latitude !== null ? 'found' : 'idle';
