import type { Money } from '../../../utils/format';

/** The backend prices in euros; the app stores minor units as integers. */
export const toMoney = (value: number | string | undefined | null): Money =>
  Math.round(Number(value ?? 0) * 100) || 0;

export const text = (value: string | undefined | null, fallback = ''): string =>
  (value ?? '').trim() || fallback;

/**
 * A field of an answer, its name read in any case: the newer Storefront
 * calls may answer `name` or `Name`, `storeRequestID` or `StoreRequestID`.
 */
export function field(source: unknown, name: string): unknown {
  if (!source || typeof source !== 'object') {
    return undefined;
  }
  const record = source as Record<string, unknown>;
  if (name in record) {
    return record[name];
  }
  const wanted = name.toLowerCase();
  const key = Object.keys(record).find(candidate => candidate.toLowerCase() === wanted);
  return key === undefined ? undefined : record[key];
}

/**
 * A merchant on the storefront is an OUTLET of a store, so its identity needs
 * all three ids the backend wants back on every follow-up call. Encoding them
 * in the id keeps screens and routes carrying one opaque string.
 */
export type MerchantRef = {
  businessTypeID: number;
  storeRequestID: number;
  outletID: number;
};

const MERCHANT_SEPARATOR = '.';

export const encodeMerchantId = (ref: MerchantRef): string =>
  [ref.businessTypeID, ref.storeRequestID, ref.outletID].join(MERCHANT_SEPARATOR);

export const decodeMerchantId = (id: string): MerchantRef => {
  const [businessTypeID, storeRequestID, outletID] = id.split(MERCHANT_SEPARATOR);
  return {
    businessTypeID: Number(businessTypeID) || 0,
    storeRequestID: Number(storeRequestID) || 0,
    outletID: Number(outletID) || 0,
  };
};

/** Products are only ever fetched in the context of the outlet selling them. */
export const encodeProductId = (merchantId: string, productID: string | number): string =>
  `${merchantId}|${productID}`;

export const decodeProductId = (
  id: string,
): { merchantId: string; productID: string } => {
  const separator = id.lastIndexOf('|');
  return separator === -1
    ? { merchantId: '', productID: id }
    : { merchantId: id.slice(0, separator), productID: id.slice(separator + 1) };
};

/**
 * A random v4 UUID. Hermes has no crypto.randomUUID, and these only make ids
 * unique per request (they are not secrets), so Math.random is enough.
 */
export const randomUuidV4 = (): string =>
  'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, char => {
    const nibble = Math.floor(Math.random() * 16);
    return (char === 'x' ? nibble : (nibble % 4) + 8).toString(16);
  });

/**
 * The backend's id "encryption" for table calls: `<id>&&_<uuid minus its first
 * 9 characters>`, fresh on every request. An id already carrying a suffix is
 * sent as it is.
 */
export const suffixId = (id: string | number, uuid: () => string = randomUuidV4): string => {
  const value = String(id);
  return value.includes('&&_') ? value : `${value}&&_${uuid().slice(9)}`;
};

/**
 * The id without the backend's random "&&_<guid>" suffix. The catalogue sends
 * a fresh suffix on every fetch, so the app keys products by the bare id and
 * adds a suffix only on the calls that need one (suffixId).
 */
export const stripIdSuffix = (id: string | number): string => String(id).split('&&')[0];
