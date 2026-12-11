import { env } from '../../config/env';
import type { LatLng } from '../../services/remote/mappers/dineIn';

/**
 * Is the customer at the restaurant? Pure, so the rule is testable apart from
 * permissions and GPS (useProximityCheck supplies those).
 *
 * The QR passphrase is public, so this — not the token — is what stops an
 * order to a table from someone who is not there.
 */

/** 'unavailable': location is off; 'timeout': it is on but no fix came in time (indoors). */
export type ProximityFailure = 'denied' | 'blocked' | 'unavailable' | 'timeout';

export type Proximity =
  | { ok: true; skipped: boolean }
  | { ok: false; reason: 'too-far'; distanceMeters: number }
  /** Beyond the radius, but the fix is too rough to say so (Android's "Approximate"). */
  | { ok: false; reason: 'imprecise' }
  | { ok: false; reason: ProximityFailure }
  /** The store has no coordinates, so nobody can be confirmed at it. */
  | { ok: false; reason: 'no-venue-location' };

export type LocationFix = { coords: LatLng; accuracy: number };

/** A fix this recent is reused; older ones are taken again before an action. */
export const LOCATION_FRESH_MS = 5 * 60 * 1000;

/**
 * How old a stored position the phone may answer with. The first check takes
 * a recent one; Try again asks for a new one, so a customer who has just
 * walked in is not refused on where they stood a minute ago.
 */
export function fixMaxAgeMs(attempt: 'first' | 'retry'): number {
  return attempt === 'retry' ? 0 : LOCATION_FRESH_MS;
}

const EARTH_RADIUS_M = 6371000;
const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

/** Great-circle distance (haversine), in metres. */
export function distanceMeters(a: LatLng, b: LatLng): number {
  const dLat = toRadians(b.latitude - a.latitude);
  const dLon = toRadians(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(a.latitude)) * Math.cos(toRadians(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * An outlet without coordinates passes (and says so) unless the app is set to
 * require them. Otherwise the measured distance must be within the radius
 * (550 m): the fix's inaccuracy does not stretch it, or an "Approximate"
 * location (off by kilometres) would let anyone nearby order. A fix that rough
 * landing outside the radius asks for precise location rather than "too far".
 */
export function evaluateProximity(
  outlet: LatLng | null,
  fix: LocationFix | null,
  failure?: ProximityFailure,
): Proximity {
  if (!outlet) {
    return env.dineIn.requireOutletCoordinates
      ? { ok: false, reason: 'no-venue-location' }
      : { ok: true, skipped: true };
  }
  if (failure) {
    return { ok: false, reason: failure };
  }
  if (!fix) {
    return { ok: false, reason: 'unavailable' };
  }

  const radius = env.dineIn.maxDistanceMeters;
  const distance = distanceMeters(outlet, fix.coords);
  if (distance <= radius) {
    return { ok: true, skipped: false };
  }
  return fix.accuracy > radius
    ? { ok: false, reason: 'imprecise' }
    : { ok: false, reason: 'too-far', distanceMeters: distance };
}

/**
 * Where a table's restaurant is: the store's own position from its catalogue
 * (GetAllStoresWithProducts storeInfo), else the outlet list's from the link
 * lookup. Null when neither has one.
 */
export function tableCoordinates(
  store: LatLng | null | undefined,
  outlet: LatLng | null | undefined,
): LatLng | null {
  return store ?? outlet ?? null;
}

/** "80 m" or "1.2 km", for "You seem to be about … away". */
export function formatDistance(meters: number): string {
  const rounded = Math.max(10, Math.round(meters / 10) * 10);
  return rounded < 1000 ? `${rounded} m` : `${(meters / 1000).toFixed(1)} km`;
}
