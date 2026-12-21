import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking } from 'react-native';

import { useAppDispatch } from '../../store/hooks';
import { venueChecked } from './dineInSlice';

import type { LatLng } from '../../services/remote/mappers/dineIn';
import {
  evaluateProximity,
  fixMaxAgeMs,
  LOCATION_FRESH_MS,
  type Proximity,
  type ProximityFailure,
} from './proximity';
import {
  getPosition,
  requestLocationPermission,
  type PositionFailure,
} from '../../services/location/currentPosition';

export { LOCATION_FRESH_MS };

async function requestPermission(): Promise<ProximityFailure | null> {
  const outcome = await requestLocationPermission();
  return outcome === 'granted' ? null : outcome;
}

const FAILURE: Record<PositionFailure, ProximityFailure> = {
  denied: 'denied',
  off: 'unavailable',
  timeout: 'timeout',
};

/**
 * Checks the phone is near `outlet`. An outlet without coordinates passes
 * without asking for permission at all. `ensureFresh()` re-checks when the
 * last result is older than LOCATION_FRESH_MS and resolves to the result, for
 * use right before a table action.
 */
export function useProximityCheck(outlet: LatLng | null) {
  const dispatch = useAppDispatch();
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
        const position = await getPosition(fixMaxAgeMs(attempt));
        outcome = position.ok
          ? evaluateProximity(target, position.fix)
          : evaluateProximity(target, null, FAILURE[position.reason]);
      }
    }

    checkedAt.current = Date.now();
    // Shared, so every screen knows whether the customer may order at the table.
    dispatch(venueChecked(outcome.ok));
    setResult(outcome);
    setStatus('done');
    return outcome;
  }, [latitude, longitude, dispatch]);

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
