import {
  cacheKey,
  createOfflineCache,
  isCacheable,
  type KeyValueStorage,
} from '../src/services/api/offlineCache';

/** An in-memory stand-in for AsyncStorage. */
function memoryStorage(): KeyValueStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: async key => data.get(key) ?? null,
    setItem: async (key, value) => {
      data.set(key, value);
    },
    removeItem: async key => {
      data.delete(key);
    },
  };
}

describe('isCacheable: what is saved for offline use', () => {
  it('saves the pages a customer browses', () => {
    for (const url of ['home/feed', 'home/dish-categories', 'merchants', 'merchants/20.348.2', 'category-venues', 'venue-items', 'chains', 'chains/348', 'products/20.348.2|31']) {
      expect(isCacheable({ url })).toBe(true);
    }
  });

  it('never saves account, order, search or checkout calls, nor anything that is not a read', () => {
    for (const url of ['orders/history', 'orders/transit', 'auth/sign-in', 'search', 'promotions/list', 'dine-in/resolve']) {
      expect(isCacheable({ url })).toBe(false);
    }
    expect(isCacheable({ url: 'merchants', method: 'POST' })).toBe(false);
  });
});

describe('cacheKey', () => {
  it('is the same for the same request whatever the order of its params', () => {
    expect(cacheKey({ url: 'merchants', params: { kind: 'restaurant', categoryId: '20' } })).toBe(
      cacheKey({ url: 'merchants', params: { categoryId: '20', kind: 'restaurant' } }),
    );
    expect(cacheKey({ url: 'merchants', params: { kind: 'market' } })).not.toBe(
      cacheKey({ url: 'merchants', params: { kind: 'restaurant' } }),
    );
  });
});

describe('createOfflineCache', () => {
  it('gives back what was saved for a request', async () => {
    const cache = createOfflineCache(memoryStorage());
    await cache.save({ url: 'home/feed' }, { deliverTo: 'Valletta' });
    await expect(cache.read({ url: 'home/feed' })).resolves.toEqual({ deliverTo: 'Valletta' });
    await expect(cache.read({ url: 'chains' })).resolves.toBeUndefined();
  });

  it('keeps only the most recently saved pages, dropping the oldest', async () => {
    const storage = memoryStorage();
    const cache = createOfflineCache(storage, { maxEntries: 2 });
    await cache.save({ url: 'merchants/1' }, 1);
    await cache.save({ url: 'merchants/2' }, 2);
    await cache.save({ url: 'merchants/1' }, 'one again');
    await cache.save({ url: 'merchants/3' }, 3);
    await expect(cache.read({ url: 'merchants/2' })).resolves.toBeUndefined();
    await expect(cache.read({ url: 'merchants/1' })).resolves.toBe('one again');
    await expect(cache.read({ url: 'merchants/3' })).resolves.toBe(3);
  });

  it('skips a response too large to keep', async () => {
    const cache = createOfflineCache(memoryStorage(), { maxBytes: 10 });
    await cache.save({ url: 'home/feed' }, { text: 'far more than ten characters' });
    await expect(cache.read({ url: 'home/feed' })).resolves.toBeUndefined();
  });

  it('reads a damaged entry as nothing saved', async () => {
    const storage = memoryStorage();
    const cache = createOfflineCache(storage);
    await cache.save({ url: 'home/feed' }, { ok: true });
    for (const key of storage.data.keys()) {
      if (key !== 'buzztill-offline:index') {
        storage.data.set(key, '{not json');
      }
    }
    await expect(cache.read({ url: 'home/feed' })).resolves.toBeUndefined();
  });
});
