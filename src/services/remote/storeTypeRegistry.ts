/**
 * Which business type each store is, by its siteHash, so an order can be
 * worded for what was bought. GetSalesLogs names an order's store by its
 * hash only; the store lists (GetAllStoresWithOutlets, GetAllStoresWithProducts)
 * carry the type, so every list the app loads teaches it here, and it is
 * kept on the phone for the next start.
 */

const STORAGE_KEY = 'storeTypes:v1';

export type StoreTypeStorage = {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
};

export type StoreTypeSource = { siteHash?: string | null; businessTypeID?: number | string | null };

/** A hash can come back with spaces where it had plus signs (decoded from a URL). */
const normalise = (siteHash: string) => siteHash.trim().replace(/ /g, '+');

export function createStoreTypes(storage: StoreTypeStorage) {
  const types = new Map<string, number>();
  let loading: Promise<void> | null = null;

  const save = () => {
    storage.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(types))).catch(() => undefined);
  };

  return {
    /** Learns the types of the stores a list named. */
    remember(stores: readonly StoreTypeSource[]): void {
      let changed = false;
      for (const store of stores) {
        const siteHash = normalise(String(store.siteHash ?? ''));
        const type = Number(store.businessTypeID) || 0;
        if (siteHash && type > 0 && types.get(siteHash) !== type) {
          types.set(siteHash, type);
          changed = true;
        }
      }
      if (changed) {
        save();
      }
    },

    /** The store's business type, when a list has named it. */
    typeOf(siteHash: string | null | undefined): number | undefined {
      return siteHash ? types.get(normalise(siteHash)) : undefined;
    },

    /** The hashes it has no type for. */
    unknown(siteHashes: readonly string[]): string[] {
      return siteHashes.filter(siteHash => siteHash && !types.has(normalise(siteHash)));
    },

    /** Reads the copy kept on the phone, once; what was learnt since starting wins. */
    load(): Promise<void> {
      loading ??= storage
        .getItem(STORAGE_KEY)
        .then(saved => {
          const parsed: unknown = saved ? JSON.parse(saved) : {};
          if (parsed && typeof parsed === 'object') {
            for (const [siteHash, type] of Object.entries(parsed as Record<string, unknown>)) {
              if (!types.has(siteHash) && Number(type) > 0) {
                types.set(siteHash, Number(type));
              }
            }
          }
        })
        .catch(() => undefined);
      return loading;
    },
  };
}

export type StoreTypes = ReturnType<typeof createStoreTypes>;
