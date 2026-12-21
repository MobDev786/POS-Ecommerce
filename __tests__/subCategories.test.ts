import {
  isUnavailable,
  subCategoriesOf,
  venueStats,
  visibleVenues,
  type VenueRow,
} from '../src/features/merchants/subCategories';
import type { CategoryVenue } from '../src/features/merchants/api/merchantsApi';
import type { Merchant, MerchantId, MerchantKind, Product, ProductId } from '../src/types';

const PLACEHOLDER = 'https://img/placeholder.jpg';

const merchant = (id: string, kind: MerchantKind = 'restaurant'): Merchant => ({
  id: id as MerchantId,
  kind,
  name: id,
  tagline: '',
  imageUrl: '',
  rating: 4.8,
  deliveryFee: 0,
  deliveryMinMinutes: 20,
  deliveryMaxMinutes: 30,
  minOrder: 0,
  isOpen: true,
  tags: [],
});

const venue = (id: string, storeRequestID: number, storeName: string, outletName: string): CategoryVenue => ({
  merchant: merchant(id),
  storeRequestID,
  storeName,
  outletName,
  soleOutlet: true,
});

const item = (id: string, tags: readonly string[], imageUrl = `https://img/${id}.jpg`): Product => ({
  id: id as ProductId,
  merchantId: 'm' as MerchantId,
  name: id,
  description: '',
  imageUrl,
  price: 2,
  isPopular: false,
  stock: 1,
  tags,
});

const KEBAB: VenueRow = {
  venue: venue('kebab-1', 348, 'Antalya Kebab', 'Main Outlet'),
  items: [item('doner', [' Doner Plates ', '']), item('cola', ['Beverages']), item('fries', [])],
};
const KEBAB_LUQA: VenueRow = {
  venue: venue('kebab-2', 348, 'Antalya Kebab', 'Luqa'),
  items: [item('wrap', ['Doner Plates'])],
};
const CAFE: VenueRow = {
  venue: venue('cafe', 355, 'markscafe', 'Main Outlet'),
  items: [item('latte', ['Beverages', 'Most ordered'], PLACEHOLDER), item('mocha', ['Most ordered']), item('pizza', ['Pizza'])],
};
const LOADING: VenueRow = { venue: venue('trio', 352, 'Trio Bites', 'Main Outlet'), items: undefined };
const EMPTY: VenueRow = { venue: venue('empty', 360, 'Empty', 'Main Outlet'), items: [] };

describe('subCategoriesOf', () => {
  it('lists each trimmed tag once, in the order first found, with the first item photo', () => {
    expect(subCategoriesOf([KEBAB, LOADING, CAFE], PLACEHOLDER)).toEqual([
      { name: 'Doner Plates', imageUrl: 'https://img/doner.jpg' },
      { name: 'Beverages', imageUrl: 'https://img/cola.jpg' },
      { name: 'Most ordered', imageUrl: 'https://img/mocha.jpg' },
      { name: 'Pizza', imageUrl: 'https://img/pizza.jpg' },
    ]);
  });

  it('has no photo when no item with the tag has one', () => {
    const row: VenueRow = { ...EMPTY, items: [item('a', ['Bare'], PLACEHOLDER)] };
    expect(subCategoriesOf([row], PLACEHOLDER)).toEqual([{ name: 'Bare', imageUrl: '' }]);
  });
});

describe('visibleVenues', () => {
  const none = { picked: null, query: '', sortAZ: false };

  it('keeps loading rows, and hides loaded rows with no items', () => {
    expect(visibleVenues([KEBAB, LOADING, EMPTY], none).map(row => row.venue.merchant.id)).toEqual([
      'kebab-1',
      'trio',
    ]);
  });

  it('narrows every venue to the picked tag and hides those without it', () => {
    const rows = visibleVenues([KEBAB, KEBAB_LUQA, CAFE], { ...none, picked: 'Doner Plates' });
    expect(rows.map(row => [row.venue.merchant.id, row.items?.map(p => p.id)])).toEqual([
      ['kebab-1', ['doner']],
      ['kebab-2', ['wrap']],
    ]);
  });

  it('matches a picked dish category to item tags whatever their case and spacing', () => {
    const rows = visibleVenues([KEBAB, KEBAB_LUQA, CAFE], { ...none, picked: '  DONER   plates ' });
    expect(rows.map(row => [row.venue.merchant.id, row.items?.map(p => p.id)])).toEqual([
      ['kebab-1', ['doner']],
      ['kebab-2', ['wrap']],
    ]);
  });

  it('keeps all items of a venue whose name matches the search, else only matching items', () => {
    expect(visibleVenues([KEBAB, CAFE], { ...none, query: 'LUQA' })).toEqual([]);
    expect(visibleVenues([KEBAB_LUQA], { ...none, query: 'luqa' })[0].items).toHaveLength(1);
    const byItem = visibleVenues([KEBAB, CAFE], { ...none, query: 'moc' });
    expect(byItem.map(row => [row.venue.merchant.id, row.items?.map(p => p.id)])).toEqual([['cafe', ['mocha']]]);
  });

  it('sorts A–Z by store and outlet name when asked', () => {
    expect(
      visibleVenues([CAFE, KEBAB_LUQA, KEBAB], { ...none, sortAZ: true }).map(row => row.venue.merchant.id),
    ).toEqual(['kebab-2', 'kebab-1', 'cafe']);
  });
});

describe('venueStats', () => {
  it('counts restaurants once per store and every item, over loaded venues with items', () => {
    expect(venueStats([KEBAB, KEBAB_LUQA, CAFE, LOADING, EMPTY])).toEqual({ places: 2, items: 7 });
  });
});

describe('isUnavailable', () => {
  const soldOut = { ...item('x', []), stock: 0 };

  it('never counts a food item as out of stock', () => {
    expect(isUnavailable(soldOut, merchant('r', 'restaurant'))).toBe(false);
  });

  it('greys out a sold-out shop item', () => {
    expect(isUnavailable(soldOut, merchant('s', 'market'))).toBe(true);
    expect(isUnavailable(item('y', []), merchant('s', 'market'))).toBe(false);
  });
});
