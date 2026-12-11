import type { TableLink } from '../../../features/dineIn/tableLink';
import { toId } from '../../../features/dineIn/tableLink';
import type { MerchantId } from '../../../types';
import type { OutletDto, StoreDto } from '../dto';
import { RemoteError } from '../httpClient';
import { encodeMerchantId, text } from './common';
import { t } from '../../../i18n/setup';

/**
 * Step A of a table link: which restaurant and which branch it means.
 *
 * Mirrors the web storefront's lookup — store by storeRequestID, outlet by the
 * numeric part of storeOutletID (first outlet when the link names none) — and
 * its error messages, word for word.
 */

export type LatLng = { latitude: number; longitude: number };

export type ResolvedRestaurant = {
  merchantId: MerchantId;
  storeRequestID: number;
  outletId: number;
  businessTypeId: number;
  restaurantName: string;
  /** Null until the backend sends outlet coordinates. */
  coordinates: LatLng | null;
};

type OutletRow = StoreDto & OutletDto;

/** The endpoint answers with stores, or sometimes with flat outlet rows. */
function asStores(data: unknown): StoreDto[] {
  const rows = Array.isArray(data) ? (data as OutletRow[]) : [];
  if (rows.every(row => Array.isArray(row.outlets))) {
    return rows;
  }

  const byStore = new Map<number, StoreDto>();
  for (const row of rows) {
    const id = toId(String(row.storeRequestID ?? ''));
    const store = byStore.get(id) ?? { ...row, outlets: [] };
    store.outlets = [...(store.outlets ?? []), row];
    byStore.set(id, store);
  }
  return [...byStore.values()];
}

const toCoordinate = (value: number | string | undefined, limit: number): number | null => {
  if (value === undefined || value === null || value === '') {
    return null;
  }
  const number = Number(value);
  return Number.isFinite(number) && Math.abs(number) <= limit ? number : null;
};

/** The outlet's position, or null when it has none (0,0 counts as none). */
export function outletCoordinates(outlet: OutletDto): LatLng | null {
  const latitude = toCoordinate(outlet.latitude ?? outlet.lat, 90);
  const longitude = toCoordinate(outlet.longitude ?? outlet.lng ?? outlet.long, 180);
  if (latitude === null || longitude === null || (latitude === 0 && longitude === 0)) {
    return null;
  }
  return { latitude, longitude };
}

export function resolveRestaurant(data: unknown, link: TableLink): ResolvedRestaurant {
  const store = asStores(data).find(
    candidate => toId(String(candidate.storeRequestID ?? '')) === link.storeId,
  );
  if (!store) {
    throw new RemoteError(
      404,
      t('app.dineIn.linkNotFound'),
    );
  }

  const outlets = store.outlets ?? [];
  const outlet = link.outletId
    ? outlets.find(candidate => toId(String(candidate.storeOutletID ?? '')) === link.outletId)
    : outlets[0];
  if (!outlet) {
    throw new RemoteError(404, `This restaurant has no outlet with id ${link.outletId}.`);
  }

  const outletId = toId(String(outlet.storeOutletID ?? ''));
  const businessTypeId = link.businessTypeId || Number(store.businessTypeID ?? 0);

  return {
    merchantId: encodeMerchantId({
      businessTypeID: businessTypeId,
      storeRequestID: link.storeId,
      outletID: outletId,
    }) as MerchantId,
    storeRequestID: link.storeId,
    outletId,
    businessTypeId,
    restaurantName: text(store.storeName, t('app.fallback.restaurant')),
    coordinates: outletCoordinates(outlet),
  };
}
