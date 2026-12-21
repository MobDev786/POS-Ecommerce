import {
  decodeMerchantId,
  decodeProductId,
  encodeMerchantId,
  encodeProductId,
  toMoney,
} from '../src/services/remote/mappers/common';
import { buildHomeFeed, mapStoreToChain, mapStoreToChainDetail, mapStoresToMerchants } from '../src/services/remote/mappers/stores';
import { mapStoreToMerchantDetail, mergeCataloguePages } from '../src/services/remote/mappers/catalogue';
import { mapLoginToSession } from '../src/services/remote/mappers/auth';
import type { MerchantId } from '../src/types';

const STORE = {
  storeRequestID: 42,
  storeName: 'Burger O Clock',
  siteHash: 'hash-42',
  // 20 is Restaurant on the tenant; 1 is Adult.
  businessTypeID: 20,
  outlets: [
    { storeOutletID: 7, outletName: 'Valletta', storeAddress: '12 Triq Hal Taxien', storeCityName: 'Valletta', isActive: true },
    { storeOutletID: 8, outletName: 'Sliema', storeCityName: 'Sliema', isActive: true },
  ],
};

const MARKET_STORE = {
  storeRequestID: 90,
  storeName: 'Buzztill Market',
  businessTypeID: 13,
  outlets: [{ storeOutletID: 1, outletName: 'Main Outlet', storeCityName: 'Qormi', isActive: true }],
};

import { CATEGORY_TILES } from '../src/services/remote/staticContent';

describe('money', () => {
  it('converts euros to integer minor units', () => {
    expect(toMoney('10.50')).toBe(1050);
    expect(toMoney(undefined)).toBe(0);
  });
});

describe('ids', () => {
  it('round-trips a merchant reference', () => {
    const id = encodeMerchantId({ businessTypeID: 1, storeRequestID: 42, outletID: 7 });
    expect(decodeMerchantId(id)).toEqual({ businessTypeID: 1, storeRequestID: 42, outletID: 7 });
  });

  it('keeps the owning merchant inside a product id', () => {
    const merchantId = '1.42.7';
    const productId = encodeProductId(merchantId, 'p-9');
    expect(decodeProductId(productId)).toEqual({ merchantId, productID: 'p-9' });
  });
});

describe('outlet names', () => {
  it('names a merchant "Store – Outlet", as the web does', () => {
    const merchants = mapStoresToMerchants([
      {
        storeRequestID: 348,
        storeName: 'Antalya Kebab Luqa',
        businessTypeID: 20,
        outlets: [
          { storeOutletID: 2, outletName: 'KickStart Outlet', storeCityName: 'Karachi', isActive: true },
          { storeOutletID: 3, outletName: ' Main Outlet ', isActive: true },
        ],
      },
    ]);
    expect(merchants.map(merchant => merchant.name)).toEqual([
      'Antalya Kebab Luqa – KickStart Outlet',
      'Antalya Kebab Luqa – Main Outlet',
    ]);
  });

  it('is just the store name when the outlet has none', () => {
    const [merchant] = mapStoresToMerchants([
      { storeRequestID: 1, storeName: 'Trio Bites', outlets: [{ storeOutletID: 1, isActive: true }] },
    ]);
    expect(merchant.name).toBe('Trio Bites');
  });

  it("names an outlet page from its storeInfo, as the menu call lists no outlets", () => {
    const detail = mapStoreToMerchantDetail(
      {
        storeRequestID: 348,
        storeName: 'Antalya Kebab Luqa',
        businessTypeID: 20,
        storeInfo: { storeOutletID: 2, outletName: 'KickStart Outlet', storeAddress: '4A Shahra-e-Faisal' },
        productsByCategory: [],
      },
      '20.348.2' as MerchantId,
      2,
    );
    expect(detail.merchant.name).toBe('Antalya Kebab Luqa – KickStart Outlet');
    expect(detail.merchant.tagline).toBe('4A Shahra-e-Faisal');
  });
});

describe('outlet pictures (outletImageURL / outletThumbnailURL)', () => {
  const PICTURED = {
    ...STORE,
    outlets: [
      { storeOutletID: 7, outletName: 'Valletta', isActive: true, outletImageURL: ' https://img/cover-7.jpg ', outletThumbnailURL: 'https://img/thumb-7.jpg' },
      { storeOutletID: 8, outletName: 'Sliema', isActive: true, outletImageURL: '', outletThumbnailURL: '' },
    ],
  };

  it("shows an outlet's own cover and logo", () => {
    const [valletta] = mapStoresToMerchants([PICTURED]);
    expect(valletta.imageUrl).toBe('https://img/cover-7.jpg');
    expect(valletta.logoUrl).toBe('https://img/thumb-7.jpg');
  });

  it('leaves the cover empty, for the Buzztill logo, and no logo when the outlet has no pictures', () => {
    const [, sliema] = mapStoresToMerchants([PICTURED]);
    expect(sliema.imageUrl).toBe('');
    expect(sliema.logoUrl).toBeUndefined();
  });

  it('leaves a brand without pictures empty, for the Buzztill logo', () => {
    const bare = { ...STORE, outlets: [{ storeOutletID: 7, isActive: true }, { storeOutletID: 8, isActive: true }] };
    expect(mapStoreToChain(bare).logoUrl).toBe('');
    expect(mapStoreToChainDetail(bare).heroImageUrl).toBe('');
  });

  it('uses the thumbnail as the cover when only a thumbnail is sent', () => {
    const [merchant] = mapStoresToMerchants([
      { ...STORE, outlets: [{ storeOutletID: 7, isActive: true, outletThumbnailURL: 'https://img/thumb-only.jpg' }] },
    ]);
    expect(merchant.imageUrl).toBe('https://img/thumb-only.jpg');
  });

  it("gives a brand the first outlet logo and cover it has", () => {
    const reversed = { ...PICTURED, outlets: [...PICTURED.outlets].reverse() };
    expect(mapStoreToChain(reversed).logoUrl).toBe('https://img/thumb-7.jpg');
    expect(mapStoreToChainDetail(reversed).heroImageUrl).toBe('https://img/cover-7.jpg');
  });
});

describe('stores', () => {
  it('maps every open outlet to its own merchant', () => {
    const merchants = mapStoresToMerchants([STORE, MARKET_STORE]);
    expect(merchants).toHaveLength(3);
    expect(merchants[0].id).toBe('20.42.7');
    expect(merchants[0].kind).toBe('restaurant');
    expect(merchants[2].kind).toBe('market');
  });

  describe("reads each outlet's opening hours (outletTimings)", () => {
    const hours = (open: string, close: string) => ({
      ...STORE,
      outletTimings: [
        {
          storeOutletID: 7,
          outletName: 'Valletta',
          timings: [1, 2, 3, 4, 5, 6, 7].map(day => ({ day, intervalMinutes: 60, ranges: [{ open, close }] })),
        },
        // Another outlet's entry, so Sliema (8) has none of its own.
        { storeOutletID: 9, timings: [] },
      ],
    });
    // Monday 12:00 on the phone's clock, which tests read hours on.
    beforeEach(() => jest.useFakeTimers({ now: new Date(2026, 11, 7, 12) }));
    afterEach(() => jest.useRealTimers());

    it('marks an outlet open, with its real closing time', () => {
      const [valletta] = mapStoresToMerchants([hours('10:00', '23:55')]);
      expect(valletta).toMatchObject({ isOpen: true, closesAt: '23:55' });
    });

    it('marks an outlet closed outside its hours, with when it opens', () => {
      const [valletta] = mapStoresToMerchants([hours('17:00', '23:00')]);
      expect(valletta).toMatchObject({ isOpen: false, opensAt: '17:00', opensToday: true });
    });

    it('leaves an outlet without hours open, with no made-up closing time', () => {
      const [, sliema] = mapStoresToMerchants([hours('17:00', '23:00')]);
      expect(sliema.isOpen).toBe(true);
      expect(sliema.closesAt).toBeUndefined();
    });

    it('reads the asked outlet\'s hours when the record has no outlets list (GetAllStoresWithProducts)', () => {
      const { outlets, ...withoutOutlets } = hours('17:00', '23:00');
      expect(outlets).toBeDefined();
      const detail = mapStoreToMerchantDetail(withoutOutlets, '20.42.7' as MerchantId, 7);
      expect(detail.merchant).toMatchObject({ isOpen: false, opensAt: '17:00' });
    });

    it("shows the store page's outlet with its hours", () => {
      const detail = mapStoreToMerchantDetail(hours('17:00', '23:00'), '20.42.7' as MerchantId, 7);
      expect(detail.merchant).toMatchObject({ isOpen: false, opensAt: '17:00' });
    });
  });

  it('drops outlets the backend marks inactive', () => {
    const closed = { ...STORE, outlets: [{ storeOutletID: 7, isActive: false }] };
    expect(mapStoresToMerchants([closed])).toHaveLength(0);
  });

  it('splits the home feed by merchant kind and lists multi-outlet brands', () => {
    const feed = buildHomeFeed([STORE, MARKET_STORE], 'Valletta');
    expect(feed.popularRestaurants).toHaveLength(2);
    expect(feed.markets).toHaveLength(1);
    expect(feed.brands.map(brand => brand.name)).toEqual(['Burger O Clock']);
    expect(feed.categories.length).toBeGreaterThan(0);
  });

  it('shows the storefront rail whatever came back, with unique tile keys', () => {
    // One store, of one business type: the rail must still be the full set, so
    // the row does not change shape with the day's catalogue.
    const feed = buildHomeFeed([MARKET_STORE], 'Valletta');
    const slugs = feed.categories.map(category => category.slug);

    expect(slugs).toEqual(CATEGORY_TILES.map(tile => tile.slug));
    expect(new Set(slugs).size).toBe(slugs.length);
    expect(feed.categories[0]).toMatchObject({ slug: 'restaurants', kind: 'restaurant' });
    expect(feed.categories.find(category => category.slug === 'groceries')).toMatchObject({
      id: '13',
      kind: 'market',
    });
  });

  it('fills the dinner and offers rows from restaurants, ordered differently', () => {
    const feed = buildHomeFeed([STORE, MARKET_STORE], 'Valletta');

    expect(feed.dinner.every(merchant => merchant.kind === 'restaurant')).toBe(true);
    expect(feed.offers.every(merchant => merchant.kind === 'restaurant')).toBe(true);
    expect(feed.offers.map(merchant => merchant.name)).toEqual(
      [...feed.dinner.map(merchant => merchant.name)].reverse(),
    );
  });
});

describe('catalogue', () => {
  const detail = mapStoreToMerchantDetail(
    {
      ...STORE,
      productsByCategory: [
        {
          categoryID: 5,
          categoryName: 'Burgers',
          products: [
            { productID: 11, productName: 'Signature Burger', retailPrice: '10.50', totalInventoryCount: 4, isActiveOnSale: true },
            { productID: 12, productName: 'Sold out', totalInventoryCount: 0, isActiveOnSale: true },
          ],
        },
        { categoryID: 6, categoryName: 'Empty', products: [] },
      ],
    },
    '1.42.7' as MerchantId,
    7,
  );

  it('leaves an item without a picture empty, for the Buzztill logo', () => {
    expect(detail.sections[0].products[0].imageUrl).toBe('');
  });

  it("keeps each product's category, which promotions can target", () => {
    expect(detail.sections[0].products[0].categoryId).toBe('5');
  });

  it('gives a product the same id on every fetch, without the random suffix', () => {
    const fetched = (suffix: string) =>
      mapStoreToMerchantDetail(
        {
          ...STORE,
          productsByCategory: [
            {
              categoryID: 5,
              categoryName: 'Burgers',
              products: [
                { productID: `11&&_${suffix}`, productName: 'Burger', totalInventoryCount: 1, isActiveOnSale: true },
              ],
            },
          ],
        },
        '1.42.7' as MerchantId,
        7,
      ).sections[0].products[0].id;
    expect(fetched('aaaa-1111')).toBe('1.42.7|11');
    expect(fetched('bbbb-2222')).toBe('1.42.7|11');
  });

  it('carries the store siteHash table calls need', () => {
    expect(detail.siteHash).toBe('hash-42');
  });

  it('keeps each product stock count', () => {
    expect(detail.sections[0].products[0].stock).toBe(4);
  });

  it('merges catalogue pages, joining sections that span pages', () => {
    const merged = mergeCataloguePages([
      {
        ...STORE,
        hasMoreProducts: true,
        productsByCategory: [{ categoryID: 5, categoryName: 'Burgers', products: [{ productID: 1 }] }],
      },
      {
        ...STORE,
        hasMoreProducts: false,
        productsByCategory: [
          { categoryID: 5, categoryName: 'Burgers', products: [{ productID: 2 }] },
          { categoryID: 6, categoryName: 'Drinks', products: [{ productID: 3 }] },
        ],
      },
    ]);

    expect(merged.productsByCategory?.map(c => c.categoryID)).toEqual([5, 6]);
    expect(merged.productsByCategory?.[0].products?.map(p => p.productID)).toEqual([1, 2]);
    expect(merged.hasMoreProducts).toBe(false);
  });

  it('keeps only sellable products and drops empty sections', () => {
    expect(detail.sections).toHaveLength(1);
    expect(detail.sections[0].products.map(p => p.name)).toEqual(['Signature Burger']);
    expect(detail.sections[0].products[0].price).toBe(1050);
  });

  it('offers reservations for restaurants only', () => {
    expect(detail.acceptsReservations).toBe(true);
  });
});

describe('auth', () => {
  it('splits the display name and keeps the token', () => {
    const session = mapLoginToSession(
      { token: 't', userID: 3, userName: 'Sara Borg', userEmail: 'sara@buzztill.com' },
      'fallback@buzztill.com',
    );
    expect(session).toEqual({
      accessToken: 't',
      user: { id: '3', firstName: 'Sara', lastName: 'Borg', email: 'sara@buzztill.com' },
    });
  });
});

describe('store coordinates (GetAllStoresWithProducts storeInfo)', () => {
  const STORE_INFO = {
    storeOutletID: 0,
    outletName: 'Main Outlet',
    storeAddress: '',
    zipCode: '0',
    latitude: 24.8595,
    longitude: 67.0665,
  };
  const detailOf = (store: Record<string, unknown>) =>
    mapStoreToMerchantDetail({ ...STORE, productsByCategory: [], ...store }, '1.42.7' as MerchantId, 7);

  it("reads the store's position from storeInfo", () => {
    expect(detailOf({ storeInfo: STORE_INFO }).coordinates).toEqual({ latitude: 24.8595, longitude: 67.0665 });
  });

  it("prefers storeInfo over the outlet row's own", () => {
    const outlets = [{ storeOutletID: 7, latitude: 35.9, longitude: 14.5 }];
    expect(detailOf({ storeInfo: STORE_INFO, outlets }).coordinates).toEqual({ latitude: 24.8595, longitude: 67.0665 });
  });

  it('falls back to the outlet row when storeInfo has no position', () => {
    const outlets = [{ storeOutletID: 7, latitude: 35.9, longitude: 14.5 }];
    const blank = { ...STORE_INFO, latitude: 0, longitude: 0 };
    expect(detailOf({ storeInfo: blank, outlets }).coordinates).toEqual({ latitude: 35.9, longitude: 14.5 });
  });

  it('has none when neither carries a position', () => {
    expect(detailOf({}).coordinates).toBeNull();
  });
});
