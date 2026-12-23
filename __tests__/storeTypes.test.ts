import { createStoreTypes } from '../src/services/remote/storeTypeRegistry';

function memoryStorage() {
  const items = new Map<string, string>();
  return {
    items,
    getItem: async (key: string) => items.get(key) ?? null,
    setItem: async (key: string, value: string) => {
      items.set(key, value);
    },
  };
}

describe('store types', () => {
  it('knows a store by its hash once a store list named it', () => {
    const types = createStoreTypes(memoryStorage());
    types.remember([{ siteHash: 'ab+cd', businessTypeID: 13 }, { siteHash: 'ef', businessTypeID: 20 }]);
    expect(types.typeOf('ab+cd')).toBe(13);
    expect(types.typeOf('ef')).toBe(20);
  });

  it('matches a hash that came back with spaces for plus signs', () => {
    const types = createStoreTypes(memoryStorage());
    types.remember([{ siteHash: 'ab+cd', businessTypeID: 13 }]);
    expect(types.typeOf('ab cd')).toBe(13);
  });

  it('knows nothing of a store no list named', () => {
    const types = createStoreTypes(memoryStorage());
    expect(types.typeOf('zz')).toBeUndefined();
    expect(types.typeOf(undefined)).toBeUndefined();
  });

  it('skips stores with no hash or no type', () => {
    const types = createStoreTypes(memoryStorage());
    types.remember([{ siteHash: '', businessTypeID: 13 }, { siteHash: 'ab', businessTypeID: 0 }, { siteHash: 'cd' }]);
    expect(types.typeOf('ab')).toBeUndefined();
    expect(types.typeOf('cd')).toBeUndefined();
  });

  it('keeps what it learnt on the phone for the next start', async () => {
    const storage = memoryStorage();
    createStoreTypes(storage).remember([{ siteHash: 'ab+cd', businessTypeID: 13 }]);
    await new Promise<void>(resolve => setImmediate(() => resolve()));
    const next = createStoreTypes(storage);
    expect(next.typeOf('ab+cd')).toBeUndefined();
    await next.load();
    expect(next.typeOf('ab+cd')).toBe(13);
  });

  it('keeps what it learnt this run over an older saved copy', async () => {
    const storage = memoryStorage();
    storage.items.set('storeTypes:v1', JSON.stringify({ 'ab+cd': 13 }));
    const types = createStoreTypes(storage);
    types.remember([{ siteHash: 'ab+cd', businessTypeID: 7 }]);
    await types.load();
    expect(types.typeOf('ab+cd')).toBe(7);
  });

  it('starts empty when the saved copy is unreadable', async () => {
    const storage = memoryStorage();
    storage.items.set('storeTypes:v1', 'not json');
    const types = createStoreTypes(storage);
    await types.load();
    expect(types.typeOf('ab')).toBeUndefined();
  });

  it('says which hashes it does not know', () => {
    const types = createStoreTypes(memoryStorage());
    types.remember([{ siteHash: 'ab', businessTypeID: 13 }]);
    expect(types.unknown(['ab', 'cd', ''])).toEqual(['cd']);
  });
});
