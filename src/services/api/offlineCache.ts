import type { ApiRequest } from './baseQuery';

/**
 * Pages saved on the phone so the app stays usable offline.
 *
 * Every read a customer browses (home, stores, menus, brands, items) is kept
 * as it last loaded; when the connection or the server is down, that copy is
 * shown instead of an error. Account, order, search and checkout calls are
 * never saved: those must be live.
 */

/** The resources worth showing from a saved copy. */
const CACHEABLE = [/^home\//, /^merchants(\/|$)/, /^category-venues$/, /^venue-items$/, /^chains(\/|$)/, /^products\/[^/]+$/];

export const isCacheable = (args: ApiRequest): boolean =>
  (args.method ?? 'GET') === 'GET' && CACHEABLE.some(pattern => pattern.test(args.url));

/** One key per request: its url and params, in a stable order. */
export function cacheKey(args: ApiRequest): string {
  const params = Object.entries(args.params ?? {})
    .filter(([, value]) => value !== undefined)
    .sort(([a], [b]) => a.localeCompare(b));
  return params.length ? `${args.url}?${JSON.stringify(params)}` : args.url;
}

export type KeyValueStorage = {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
  removeItem: (key: string) => Promise<void>;
};

export type OfflineCache = {
  save: (args: ApiRequest, data: unknown) => Promise<void>;
  /** The saved copy, or undefined when there is none. */
  read: (args: ApiRequest) => Promise<unknown>;
};

const PREFIX = 'buzztill-offline:';
const INDEX = `${PREFIX}index`;

/**
 * Most recently saved first, capped, so the phone keeps the pages in use and
 * never grows without bound; one response over `maxBytes` is not kept.
 */
export function createOfflineCache(
  storage: KeyValueStorage,
  { maxEntries = 60, maxBytes = 1_500_000 }: { maxEntries?: number; maxBytes?: number } = {},
): OfflineCache {
  // Writes run one after another, so two saves never race on the index.
  let queue: Promise<void> = Promise.resolve();

  const readIndex = async (): Promise<string[]> => {
    try {
      const parsed = JSON.parse((await storage.getItem(INDEX)) ?? '[]');
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
      return [];
    }
  };

  return {
    save(args, data) {
      const key = cacheKey(args);
      const write = async () => {
        let json: string;
        try {
          json = JSON.stringify(data);
        } catch {
          return;
        }
        if (json === undefined || json.length > maxBytes) {
          return;
        }
        const index = [key, ...(await readIndex()).filter(known => known !== key)];
        const dropped = index.splice(maxEntries);
        await storage.setItem(PREFIX + key, json);
        await storage.setItem(INDEX, JSON.stringify(index));
        await Promise.all(dropped.map(old => storage.removeItem(PREFIX + old)));
      };
      queue = queue.then(write).catch(() => undefined);
      return queue;
    },

    async read(args) {
      await queue;
      try {
        const json = await storage.getItem(PREFIX + cacheKey(args));
        return json === null ? undefined : JSON.parse(json);
      } catch {
        return undefined;
      }
    },
  };
}
