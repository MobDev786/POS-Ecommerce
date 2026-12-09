import { getPosition, requestLocationPermission } from '../../services/location/currentPosition';
import { mapNominatim, type AddressFields } from './reverseGeocode';

export type LocatedAddress = { latitude: number; longitude: number; fields: AddressFields | null };

export type LocateFailure = 'denied' | 'unavailable';

/**
 * "Use my location": the phone's position (GPS, Wi-Fi or cell), then one reverse lookup. The lookup is
 * identified by the app only, never by anything about the user. A failed
 * lookup still returns the coordinates, so the rest can be typed in.
 */
export async function locateAddress(): Promise<LocatedAddress | LocateFailure> {
  if ((await requestLocationPermission()) !== 'granted') {
    return 'denied';
  }

  const position = await getPosition(60000);
  if (!position.ok) {
    return position.reason === 'denied' ? 'denied' : 'unavailable';
  }

  const { latitude, longitude } = position.fix.coords;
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
