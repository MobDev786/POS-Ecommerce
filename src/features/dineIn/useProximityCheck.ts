import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, PermissionsAndroid, Platform } from 'react-native';
import Geolocation from '@react-native-community/geolocation';

import type { LatLng } from '../../services/remote/mappers/dineIn';
import {
  evaluateProximity,
  fixMaxAgeMs,
  LOCATION_FRESH_MS,
  type LocationFix,
  type Proximity,
  type ProximityFailure,
} from './proximity';
import { t } from '../../i18n/setup';

export { LOCATION_FRESH_MS };

const rationale = () => ({
  title: t('app.dineIn.rationaleTitle'),
  message: t('app.dineIn.rationaleMessage'),
  buttonPositive: t('app.dineIn.rationaleAllow'),
  buttonNegative: t('app.dineIn.rationaleNotNow'),
});

async function requestPermission(): Promise<ProximityFailure | null> {
  if (Platform.OS !== 'android') {
    return null; // iOS is configured when it ships; Geolocation asks there.
  }
  const result = await PermissionsAndroid.request(
    PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
    rationale(),
  );
  if (result === PermissionsAndroid.RESULTS.GRANTED) {
    return null;
  }
  return result === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN ? 'blocked' : 'denied';
}

const currentFix = (attempt: 'first' | 'retry') =>
  new Promise<LocationFix>((resolve, reject) => {
    Geolocation.getCurrentPosition(
      position =>
        resolve({
          coords: { latitude: position.coords.latitude, longitude: position.coords.longitude },
          accuracy: position.coords.accuracy ?? 0,
        }),
      reject,
      { enableHighAccuracy: true, timeout: 15000, maximumAge: fixMaxAgeMs(attempt) },
    );
  });

/**
 * Checks the phone is near `outlet`. An outlet without coordinates passes
 * without asking for permission at all. `ensureFresh()` re-checks when the
 * last result is older than LOCATION_FRESH_MS and resolves to the result, for
 * use right before a table action.
 */
export function useProximityCheck(outlet: LatLng | null) {
  const [status, setStatus] = useState<'checking' | 'done'>('checking');
  const [result, setResult] = useState<Proximity | null>(null);
  const checkedAt = useRef(0);
  const latitude = outlet?.latitude;
  const longitude = outlet?.longitude;

  const check = useCallback(async (attempt: 'first' | 'retry' = 'first'): Promise<Proximity> => {
    const target =
      latitude === undefined || longitude === undefined ? null : { latitude, longitude };
    setStatus('checking');

    let outcome = evaluateProximity(target, null);
    const settled = outcome.ok ? outcome.skipped : outcome.reason === 'no-venue-location';
    if (!settled) {
      const failure = await requestPermission();
      if (failure) {
        outcome = evaluateProximity(target, null, failure);
      } else {
        try {
          outcome = evaluateProximity(target, await currentFix(attempt));
        } catch {
          outcome = evaluateProximity(target, null, 'unavailable');
        }
      }
    }

    checkedAt.current = Date.now();
    setResult(outcome);
    setStatus('done');
    return outcome;
  }, [latitude, longitude]);

  useEffect(() => {
    check();
  }, [check]);

  const ensureFresh = useCallback(
    async (): Promise<Proximity> =>
      result && Date.now() - checkedAt.current < LOCATION_FRESH_MS ? result : check(),
    [result, check],
  );

  const retryCheck = useCallback(() => check('retry'), [check]);

  const openSettings = useCallback(() => {
    Linking.openSettings().catch(() => undefined);
  }, []);

  return { status, result, retry: retryCheck, ensureFresh, openSettings };
}
