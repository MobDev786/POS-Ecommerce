import { PermissionsAndroid, Platform } from 'react-native';
import Geolocation from '@react-native-community/geolocation';
import { mapNominatim, type AddressFields } from './reverseGeocode';
import { t } from '../../i18n/setup';

export type LocatedAddress = { latitude: number; longitude: number; fields: AddressFields | null };

export type LocateFailure = 'denied' | 'unavailable';

const rationale = () => ({
  title: t('app.addresses.locateTitle'),
  message: t('app.addresses.locateMessage'),
  buttonPositive: t('app.addresses.allow'),
  buttonNegative: t('app.addresses.notNow'),
});

/**
 * "Use my location": the GPS position, then one reverse lookup. The lookup is
 * identified by the app only, never by anything about the user. A failed
 * lookup still returns the coordinates, so the rest can be typed in.
 */
export async function locateAddress(): Promise<LocatedAddress | LocateFailure> {
  if (Platform.OS === 'android') {
    const result = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
      rationale(),
    );
    if (result !== PermissionsAndroid.RESULTS.GRANTED) {
      return 'denied';
    }
  }

  let coords: { latitude: number; longitude: number };
  try {
    coords = await new Promise((resolve, reject) =>
      Geolocation.getCurrentPosition(
        position => resolve(position.coords),
        reject,
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
      ),
    );
  } catch {
    return 'unavailable';
  }

  const { latitude, longitude } = coords;
  try {
    const response = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}&zoom=18&addressdetails=1`,
      { headers: { 'User-Agent': 'BuzztillApp/1.0', Accept: 'application/json' } },
    );
    if (!response.ok) {
      return { latitude, longitude, fields: null };
    }
    return { latitude, longitude, fields: mapNominatim(await response.json()) };
  } catch {
    return { latitude, longitude, fields: null };
  }
}
