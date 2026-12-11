import { PermissionsAndroid, Platform } from 'react-native';

import {
  getPosition,
  locationGrant,
  permissionOutcome,
  requestPreciseLocation,
  type PositionGetter,
} from '../src/services/location/currentPosition';

type Call = { enableHighAccuracy?: boolean; timeout?: number; maximumAge?: number };

/** A fake that answers each call in turn: a fix, or an error code. */
function fakeGetter(answers: (number | { accuracy: number })[]) {
  const calls: Call[] = [];
  const getter: PositionGetter = (success, error, options) => {
    calls.push(options ?? {});
    const answer = answers[calls.length - 1];
    if (typeof answer === 'number') {
      error({ code: answer, message: '' });
    } else {
      success({ coords: { latitude: 35.9, longitude: 14.5, accuracy: answer.accuracy } });
    }
  };
  return { getter, calls };
}

const TIMEOUT = 3;
const UNAVAILABLE = 2;
const DENIED = 1;

describe('getPosition', () => {
  it('returns a precise fix when one comes', async () => {
    const { getter, calls } = fakeGetter([{ accuracy: 12 }]);
    await expect(getPosition(60000, getter)).resolves.toEqual({
      ok: true,
      fix: { coords: { latitude: 35.9, longitude: 14.5 }, accuracy: 12 },
    });
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ enableHighAccuracy: true, maximumAge: 60000 });
  });

  it('falls back to a rough fix when the precise one times out (indoors)', async () => {
    const { getter, calls } = fakeGetter([TIMEOUT, { accuracy: 80 }]);
    await expect(getPosition(0, getter)).resolves.toMatchObject({ ok: true, fix: { accuracy: 80 } });
    expect(calls[1]).toMatchObject({ enableHighAccuracy: false });
  });

  it('reports a timeout when neither fix comes, not "location off"', async () => {
    const { getter } = fakeGetter([TIMEOUT, TIMEOUT]);
    await expect(getPosition(0, getter)).resolves.toEqual({ ok: false, reason: 'timeout' });
  });

  it('tries the rough fix when the precise one is unavailable (approximate permission)', async () => {
    const { getter, calls } = fakeGetter([UNAVAILABLE, { accuracy: 500 }]);
    await expect(getPosition(0, getter)).resolves.toMatchObject({ ok: true, fix: { accuracy: 500 } });
    expect(calls[1]).toMatchObject({ enableHighAccuracy: false });
  });

  it('reports location off when neither fix is possible', async () => {
    const { getter } = fakeGetter([UNAVAILABLE, UNAVAILABLE]);
    await expect(getPosition(0, getter)).resolves.toEqual({ ok: false, reason: 'off' });
  });

  it('does not try again when permission is refused', async () => {
    const { getter, calls } = fakeGetter([DENIED]);
    await getPosition(0, getter);
    expect(calls).toHaveLength(1);
  });

  it('reports a refused permission', async () => {
    const { getter } = fakeGetter([DENIED]);
    await expect(getPosition(0, getter)).resolves.toEqual({ ok: false, reason: 'denied' });
  });

  it('reports a getter that always throws as location off', async () => {
    const getter: PositionGetter = () => {
      throw new Error('no provider');
    };
    await expect(getPosition(0, getter)).resolves.toEqual({ ok: false, reason: 'off' });
  });
});

describe('permissionOutcome', () => {
  const FINE = 'android.permission.ACCESS_FINE_LOCATION';
  const COARSE = 'android.permission.ACCESS_COARSE_LOCATION';

  it('is granted with precise location', () => {
    expect(permissionOutcome({ [FINE]: 'granted', [COARSE]: 'granted' })).toBe('granted');
  });

  it('is granted when the customer picks Approximate', () => {
    expect(permissionOutcome({ [FINE]: 'denied', [COARSE]: 'granted' })).toBe('granted');
  });

  it('is denied when both are refused', () => {
    expect(permissionOutcome({ [FINE]: 'denied', [COARSE]: 'denied' })).toBe('denied');
  });

  it('is blocked when Android will not ask again', () => {
    expect(permissionOutcome({ [FINE]: 'never_ask_again', [COARSE]: 'never_ask_again' })).toBe('blocked');
  });
});

describe('locationGrant', () => {
  const FINE = 'android.permission.ACCESS_FINE_LOCATION';
  const COARSE = 'android.permission.ACCESS_COARSE_LOCATION';

  it('is precise when precise location is granted', () => {
    expect(locationGrant({ [FINE]: 'granted', [COARSE]: 'granted' })).toBe('precise');
  });

  it('is approximate when the customer keeps Approximate', () => {
    expect(locationGrant({ [FINE]: 'denied', [COARSE]: 'granted' })).toBe('approximate');
    expect(locationGrant({ [FINE]: 'never_ask_again', [COARSE]: 'granted' })).toBe('approximate');
  });

  it('is denied or blocked as permissionOutcome says', () => {
    expect(locationGrant({ [FINE]: 'denied', [COARSE]: 'denied' })).toBe('denied');
    expect(locationGrant({ [FINE]: 'never_ask_again', [COARSE]: 'never_ask_again' })).toBe('blocked');
  });
});

describe('requestPreciseLocation on Android', () => {
  const os = Platform.OS;
  beforeEach(() => {
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
  });
  afterEach(() => {
    Object.defineProperty(Platform, 'OS', { value: os, configurable: true });
    jest.restoreAllMocks();
  });

  it('asks again while only approximate is granted, so Android offers precise', async () => {
    jest
      .spyOn(PermissionsAndroid, 'check')
      .mockImplementation(permission => Promise.resolve(permission === PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION));
    const request = jest.spyOn(PermissionsAndroid, 'requestMultiple').mockResolvedValue({
      [PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION]: 'granted',
      [PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION]: 'granted',
    } as never);
    expect(await requestPreciseLocation()).toBe('precise');
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('does not ask when precise is already granted', async () => {
    jest.spyOn(PermissionsAndroid, 'check').mockResolvedValue(true);
    const request = jest.spyOn(PermissionsAndroid, 'requestMultiple');
    expect(await requestPreciseLocation()).toBe('precise');
    expect(request).not.toHaveBeenCalled();
  });
});

describe('getPosition when the phone never answers', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('gives up on each try itself, then reports a timeout', async () => {
    let calls = 0;
    const silent: PositionGetter = () => {
      calls += 1;
    };
    const result = getPosition(0, silent);
    await jest.advanceTimersByTimeAsync(10000);
    expect(calls).toBe(2);
    await jest.advanceTimersByTimeAsync(10000);
    await expect(result).resolves.toEqual({ ok: false, reason: 'timeout' });
  });

  it('ignores an answer that comes after giving up', async () => {
    let late: ((p: { coords: { latitude: number; longitude: number } }) => void) | undefined;
    const slow: PositionGetter = success => {
      late = success;
    };
    const result = getPosition(0, slow);
    await jest.advanceTimersByTimeAsync(20000);
    late?.({ coords: { latitude: 1, longitude: 1 } });
    await expect(result).resolves.toEqual({ ok: false, reason: 'timeout' });
  });
});
