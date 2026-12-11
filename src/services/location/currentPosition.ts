import { PermissionsAndroid, Platform } from 'react-native';

import type { LatLng } from '../remote/mappers/dineIn';

export type PositionFix = { coords: LatLng; accuracy: number };

/** Why no position came: permission refused, location switched off, or no fix in time. */
export type PositionFailure = 'denied' | 'off' | 'timeout';

export type PositionResult = { ok: true; fix: PositionFix } | { ok: false; reason: PositionFailure };

type GeoOptions = { enableHighAccuracy?: boolean; timeout?: number; maximumAge?: number };

/** Geolocation.getCurrentPosition's shape, so tests can stand in for the phone. */
export type PositionGetter = (
  success: (position: { coords: { latitude: number; longitude: number; accuracy?: number | null } }) => void,
  error: (error: { code: number; message: string }) => void,
  options?: GeoOptions,
) => void;

// The W3C codes Geolocation reports.
const PERMISSION_DENIED = 1;
const TIMEOUT = 3;

/** Each try gets this long; two tries keep the wait under ~20s in all. */
const ATTEMPT_TIMEOUT_MS = 10000;

/**
 * The library's Android LocationManager path: it honours `timeout` and says
 * "unavailable" only when no provider is on. (Its Play Services path does
 * neither, and skips updates within 100 m of the last one.) High accuracy
 * asks the GPS chip; low accuracy asks the network provider (Wi-Fi and cell
 * towers), which answers indoors where GPS often cannot.
 */
function phoneGetter(): PositionGetter {
  return require('@react-native-community/geolocation').default.getCurrentPosition;
}

/**
 * One request, with its own deadline as well, in case the phone never
 * answers. The first answer wins.
 */
function attempt(getter: PositionGetter, options: GeoOptions): Promise<PositionResult> {
  return new Promise(outer => {
    let settled = false;
    const deadline = setTimeout(() => resolve({ ok: false, reason: 'timeout' }), ATTEMPT_TIMEOUT_MS);
    function resolve(result: PositionResult) {
      if (!settled) {
        settled = true;
        clearTimeout(deadline);
        outer(result);
      }
    }
    try {
      getter(
        position =>
          resolve({
            ok: true,
            fix: {
              coords: { latitude: position.coords.latitude, longitude: position.coords.longitude },
              accuracy: position.coords.accuracy ?? 0,
            },
          }),
        error =>
          resolve({
            ok: false,
            reason: error.code === PERMISSION_DENIED ? 'denied' : error.code === TIMEOUT ? 'timeout' : 'off',
          }),
        options,
      );
    } catch {
      resolve({ ok: false, reason: 'off' });
    }
  });
}

/**
 * The phone's position, at most `maxAgeMs` old. A precise (GPS) fix first;
 * if that fails for any reason but a refused permission (indoors, or only
 * approximate location allowed), a rougher one from Wi-Fi and cell towers.
 * Callers that check distance count the fix's accuracy in the customer's favour.
 */
export async function getPosition(maxAgeMs: number, getter: PositionGetter = phoneGetter()): Promise<PositionResult> {
  const precise = await attempt(getter, {
    enableHighAccuracy: true,
    timeout: ATTEMPT_TIMEOUT_MS,
    maximumAge: maxAgeMs,
  });
  if (precise.ok || precise.reason === 'denied') {
    return precise;
  }
  return attempt(getter, { enableHighAccuracy: false, timeout: ATTEMPT_TIMEOUT_MS, maximumAge: maxAgeMs });
}

export type PermissionOutcome = 'granted' | 'denied' | 'blocked';

const FINE = 'android.permission.ACCESS_FINE_LOCATION';
const COARSE = 'android.permission.ACCESS_COARSE_LOCATION';

/**
 * Either grant will do: on Android 12+ the customer may pick "Approximate",
 * which grants coarse only, and that is enough to place them at a venue.
 */
export function permissionOutcome(results: Record<string, string>): PermissionOutcome {
  const answers = [results[FINE], results[COARSE]];
  if (answers.includes('granted')) {
    return 'granted';
  }
  return answers.every(answer => answer === 'never_ask_again') ? 'blocked' : 'denied';
}

/**
 * Asks for precise and approximate location together, as Android 12+
 * requires; the customer may grant either.
 */
export async function requestLocationPermission(): Promise<PermissionOutcome> {
  if (Platform.OS !== 'android') {
    return 'granted'; // iOS is configured when it ships; Geolocation asks there.
  }
  // Asking again while approximate is granted would make Android offer
  // "Change to precise?" on every check.
  const granted = await Promise.all([
    PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION),
    PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION),
  ]);
  if (granted.includes(true)) {
    return 'granted';
  }
  const results = await PermissionsAndroid.requestMultiple([
    PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
    PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION,
  ]);
  return permissionOutcome(results);
}

/** How much location the phone shares: precise, approximate only, or none. */
export type LocationGrant = 'precise' | 'approximate' | 'denied' | 'blocked';

export function locationGrant(results: Record<string, string>): LocationGrant {
  if (results[FINE] === 'granted') {
    return 'precise';
  }
  if (results[COARSE] === 'granted') {
    return 'approximate';
  }
  return permissionOutcome(results) === 'blocked' ? 'blocked' : 'denied';
}

/**
 * For a customer's own tap ("Use my location"): unless precise location is
 * already granted, asks again. With approximate granted, Android 12+ then
 * offers "Change to precise location", the only way back short of Settings.
 */
export async function requestPreciseLocation(): Promise<LocationGrant> {
  if (Platform.OS !== 'android') {
    return 'precise'; // iOS is configured when it ships; Geolocation asks there.
  }
  if (await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION)) {
    return 'precise';
  }
  const results = await PermissionsAndroid.requestMultiple([
    PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
    PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION,
  ]);
  return locationGrant(results);
}
