import { mapCatalogOutlets } from '../src/services/remote/mappers/catalogOutlets';
import { catalogGate, outletPasses, venuePlan, type CatalogAnswer } from '../src/features/merchants/catalogFilter';

describe('mapCatalogOutlets (SearchProducts, GetOutletsByTag)', () => {
  it('reads whether the catalog is set up and the outlets it names', () => {
    expect(
      mapCatalogOutlets({ available: true, outlets: [{ storeRequestID: 101, storeOutletID: 3, extra: 'x' }] }),
    ).toEqual({ available: true, outlets: [{ storeRequestID: 101, storeOutletID: 3 }] });
  });

  it('reads field names in any case', () => {
    expect(mapCatalogOutlets({ Available: true, Outlets: [{ StoreRequestID: '7', StoreOutletID: 0 }] })).toEqual({
      available: true,
      outlets: [{ storeRequestID: 7, storeOutletID: 0 }],
    });
  });

  it('treats anything but available: true as not set up', () => {
    expect(mapCatalogOutlets({ available: false, outlets: [{ storeRequestID: 1, storeOutletID: 1 }] }).available).toBe(false);
    expect(mapCatalogOutlets({ outlets: [] }).available).toBe(false);
    expect(mapCatalogOutlets(null).available).toBe(false);
    expect(mapCatalogOutlets('nope').available).toBe(false);
  });

  it('drops outlets without a store', () => {
    expect(mapCatalogOutlets({ available: true, outlets: [{ storeOutletID: 3 }, null] }).outlets).toEqual([]);
  });
});

const catalog = { available: true, outlets: [{ storeRequestID: 101, storeOutletID: 3 }, { storeRequestID: 205, storeOutletID: 9 }] };

describe('outletPasses', () => {
  it('passes an outlet the catalog names', () => {
    expect(outletPasses(catalog, { storeRequestID: 101, outletID: 3, name: 'Pizza Place' })).toBe(true);
  });

  it("does not pass another outlet of the same store", () => {
    expect(outletPasses(catalog, { storeRequestID: 101, outletID: 4, name: 'Pizza Place' })).toBe(false);
  });

  it('passes a venue with no outlet when its store is named', () => {
    expect(outletPasses(catalog, { storeRequestID: 205, outletID: 0, name: 'Shop' })).toBe(true);
    expect(outletPasses(catalog, { storeRequestID: 999, outletID: 0, name: 'Shop' })).toBe(false);
  });

  it('passes a venue whose name has the search term, for a search', () => {
    expect(outletPasses(catalog, { storeRequestID: 999, outletID: 1, name: 'Burger Barn Luqa' }, 'burger')).toBe(true);
    expect(outletPasses(catalog, { storeRequestID: 999, outletID: 1, name: 'Burger Barn Luqa' })).toBe(false);
  });
});

describe('catalogGate', () => {
  const venue = (storeRequestID: number, outletID: number, name = 'Venue') => ({ storeRequestID, outletID, name });
  const loading: CatalogAnswer = { status: 'loading' };
  const answered = (answer: typeof catalog | null): CatalogAnswer =>
    answer ? { status: 'answered', catalog: answer } : { status: 'failed' };

  it('loads every venue when neither a search nor a tag is set', () => {
    expect(catalogGate({ term: '', search: null, tag: null, tagged: null })).toBe('all');
  });

  it('waits while an answer it needs is on its way', () => {
    expect(catalogGate({ term: 'burger', search: loading, tag: null, tagged: null })).toBe('wait');
    expect(catalogGate({ term: '', search: null, tag: 'Seafood', tagged: loading })).toBe('wait');
    expect(catalogGate({ term: 'x', search: answered(catalog), tag: 'Seafood', tagged: loading })).toBe('wait');
  });

  it('loads every venue when the catalog failed or is not set up', () => {
    expect(catalogGate({ term: 'burger', search: answered(null), tag: null, tagged: null })).toBe('all');
    const notReady = { available: false, outlets: [] };
    expect(catalogGate({ term: '', search: null, tag: 'Seafood', tagged: answered(notReady) })).toBe('all');
  });

  it('loads only the venues the catalog names', () => {
    const gate = catalogGate({ term: 'burger', search: answered(catalog), tag: null, tagged: null });
    expect(gate).not.toBe('all');
    expect(typeof gate === 'function' && gate(venue(101, 3))).toBe(true);
    expect(typeof gate === 'function' && gate(venue(300, 1))).toBe(false);
    expect(typeof gate === 'function' && gate(venue(300, 1, 'Burger Barn'))).toBe(true);
  });

  it('does not let a tag pass a venue by its name', () => {
    const gate = catalogGate({ term: '', search: null, tag: 'Burger', tagged: answered(catalog) });
    expect(typeof gate === 'function' && gate(venue(300, 1, 'Burger Barn'))).toBe(false);
  });

  it('needs a venue to pass both a search and a tag', () => {
    const tagged = { available: true, outlets: [{ storeRequestID: 101, storeOutletID: 3 }] };
    const gate = catalogGate({ term: 'burger', search: answered(catalog), tag: 'Seafood', tagged: answered(tagged) });
    expect(typeof gate === 'function' && gate(venue(101, 3))).toBe(true);
    expect(typeof gate === 'function' && gate(venue(205, 9))).toBe(false);
  });

  it('narrows by the one that answered when the other failed', () => {
    const gate = catalogGate({ term: 'burger', search: answered(null), tag: 'Seafood', tagged: answered(catalog) });
    expect(typeof gate === 'function' && gate(venue(205, 9))).toBe(true);
    expect(typeof gate === 'function' && gate(venue(300, 1, 'Burger Barn'))).toBe(false);
  });
});

describe('venuePlan', () => {
  const venue = (storeRequestID: number, outletID: number, storeName = 'Store', outletName = '') =>
    ({
      merchant: { id: `20.${storeRequestID}.${outletID}` },
      storeRequestID,
      storeName,
      outletName,
      soleOutlet: true,
    }) as never;

  it('loads every venue, or none yet', () => {
    const venues = [venue(1, 1), venue(2, 0)];
    expect(venuePlan(venues, 'all')).toEqual(['load', 'load']);
    expect(venuePlan(venues, 'wait')).toEqual(['wait', 'wait']);
  });

  it('skips the venues the gate does not pass, reading the outlet from the merchant id', () => {
    const seen: unknown[] = [];
    const plan = venuePlan([venue(1, 3, 'Grill', 'Luqa'), venue(2, 0)], v => {
      seen.push(v);
      return v.storeRequestID === 1;
    });
    expect(plan).toEqual(['load', 'skip']);
    expect(seen[0]).toEqual({ storeRequestID: 1, outletID: 3, name: 'Grill Luqa' });
    expect(seen[1]).toEqual({ storeRequestID: 2, outletID: 0, name: 'Store' });
  });
});
