import {
  buildSearchEntries,
  matchesTerm,
  searchCatalogue,
  type SearchEntry,
} from '../src/services/remote/mappers/search';
import type { StoreWithProductsDto } from '../src/services/remote/dto';
import type { Merchant, MerchantId, Product, ProductId } from '../src/types';

describe('matchesTerm', () => {
  it('matches words that start with the term', () => {
    expect(matchesTerm('Ice Cream', 'ice')).toBe(true);
    expect(matchesTerm('Iced Latte', 'ice')).toBe(true);
    expect(matchesTerm('Vanilla ice cream', 'ICE')).toBe(true);
  });

  it('does not match the term inside a word', () => {
    expect(matchesTerm('Fried Rice', 'ice')).toBe(false);
    expect(matchesTerm('Orange Juice', 'ice')).toBe(false);
  });

  it('ignores accents', () => {
    expect(matchesTerm('Café Nero', 'cafe')).toBe(true);
  });

  it('needs every word of the term to start a word', () => {
    expect(matchesTerm('Ice Cream Cone', 'ice cr')).toBe(true);
    expect(matchesTerm('Ice Cream Cone', 'ice tea')).toBe(false);
  });

  it('matches nothing for a blank term', () => {
    expect(matchesTerm('Ice Cream', '   ')).toBe(false);
  });
});

const merchant = (id: string, name: string, isOpen: boolean): Merchant => ({
  id: id as MerchantId,
  kind: 'restaurant',
  name,
  tagline: '',
  imageUrl: '',
  rating: 4.8,
  deliveryFee: 0,
  deliveryMinMinutes: 20,
  deliveryMaxMinutes: 30,
  minOrder: 0,
  isOpen,
  tags: [],
});

const product = (merchantId: string, id: string, name: string): Product => ({
  id: `${merchantId}~${id}` as ProductId,
  merchantId: merchantId as MerchantId,
  name,
  description: '',
  imageUrl: '',
  price: 2.5,
  isPopular: false,
  stock: 5,
});

describe('searchCatalogue', () => {
  const closedCafe: SearchEntry = {
    merchant: merchant('4.1.1', 'Ice Palace', false),
    products: [product('4.1.1', '10', 'Ice Cream')],
  };
  const openCafe: SearchEntry = {
    merchant: merchant('4.2.1', 'Marks Cafe', true),
    products: [product('4.2.1', '20', 'Iced Latte'), product('4.2.1', '21', 'Fried Rice')],
  };

  it('finds stores and items, each item with its store', () => {
    const results = searchCatalogue([closedCafe, openCafe], 'ice');

    expect(results.merchants.map(m => m.name)).toEqual(['Ice Palace']);
    expect(results.products.map(hit => [hit.product.name, hit.merchant.name])).toEqual([
      ['Iced Latte', 'Marks Cafe'],
      ['Ice Cream', 'Ice Palace'],
    ]);
  });

  it('keeps closed stores and their items, after the open ones', () => {
    const results = searchCatalogue([closedCafe, openCafe], 'ice');

    expect(results.products.map(hit => hit.merchant.isOpen)).toEqual([true, false]);
    expect(results.merchants[0].isOpen).toBe(false);
  });

  it('caps each list', () => {
    const many: SearchEntry = {
      merchant: merchant('4.3.1', 'Ice World', true),
      products: Array.from({ length: 50 }, (_, i) => product('4.3.1', String(i), `Ice ${i}`)),
    };
    expect(searchCatalogue([many], 'ice').products).toHaveLength(30);
  });

  it('finds nothing for a blank term', () => {
    expect(searchCatalogue([closedCafe, openCafe], ' ')).toEqual({ merchants: [], products: [] });
  });
});

describe('buildSearchEntries', () => {
  // Monday 12:00 on the phone's clock, which tests read hours on.
  beforeEach(() => jest.useFakeTimers({ now: new Date(2026, 11, 7, 12) }));
  afterEach(() => jest.useRealTimers());

  const STORE = {
    storeRequestID: 42,
    storeName: 'Marks Cafe',
    businessTypeID: 4,
    outlets: [
      { storeOutletID: 7, outletName: 'Valletta', storeCityName: 'Valletta', isActive: true },
      { storeOutletID: 8, outletName: 'Sliema', storeCityName: 'Sliema', isActive: true },
      { storeOutletID: 9, outletName: 'Gone', isActive: false },
    ],
  };

  const everyDay = (open: string, close: string) =>
    [1, 2, 3, 4, 5, 6, 7].map(day => ({ day, intervalMinutes: 60, ranges: [{ open, close }] }));

  // What GetAllStoresWithProducts answers for one outlet: no outlets list,
  // that outlet's hours and its catalogue.
  const catalogue = (outletID: number, open: string, close: string): StoreWithProductsDto => ({
    storeRequestID: 42,
    storeName: 'Marks Cafe',
    businessTypeID: 4,
    outletTimings: [{ storeOutletID: outletID, timings: everyDay(open, close) }],
    productsByCategory: [
      {
        categoryID: 1,
        categoryName: 'Desserts',
        products: [
          { productID: 10, productName: 'Ice Cream', retailPrice: 3, totalInventoryCount: 4 },
          { productID: 11, productName: 'Ice Lolly', retailPrice: 1, totalInventoryCount: 0 },
        ],
      },
    ],
  });

  it("asks for each active outlet's catalogue and reads its hours", async () => {
    const asked: number[] = [];
    const entries = await buildSearchEntries([STORE], async (_merchantId, outletID) => {
      asked.push(outletID);
      return outletID === 7 ? catalogue(7, '10:00', '23:00') : catalogue(8, '17:00', '23:00');
    });

    expect(asked.sort()).toEqual([7, 8]);
    expect(entries.map(entry => [entry.merchant.name, entry.merchant.isOpen])).toEqual([
      ['Marks Cafe Valletta', true],
      ['Marks Cafe Sliema', false],
    ]);
    expect(entries[1].merchant.opensAt).toBe('17:00');
  });

  it('keeps only items that are on sale and in stock', async () => {
    const entries = await buildSearchEntries([STORE], async (_id, outletID) =>
      catalogue(outletID, '10:00', '23:00'),
    );
    expect(entries[0].products.map(p => p.name)).toEqual(['Ice Cream']);
  });

  it('skips an outlet whose catalogue fails, keeping the rest', async () => {
    const entries = await buildSearchEntries([STORE], async (_id, outletID) => {
      if (outletID === 8) {
        throw new Error('down');
      }
      return catalogue(outletID, '10:00', '23:00');
    });
    expect(entries.map(entry => entry.merchant.name)).toEqual(['Marks Cafe Valletta']);
  });

  it('fails when every outlet fails, so the screen can say so', async () => {
    await expect(
      buildSearchEntries([STORE], async () => {
        throw new Error('down');
      }),
    ).rejects.toThrow('down');
  });
});
