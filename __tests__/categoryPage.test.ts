import {
  categoryVenues,
  retriesMainOutlet,
  venueProducts,
} from '../src/services/remote/mappers/categoryPage';
import type { StoreDto, StoreWithProductsDto } from '../src/services/remote/dto';
import { decodeMerchantId } from '../src/services/remote/mappers/common';
import type { MerchantId } from '../src/types';

describe('categoryVenues', () => {
  const stores: StoreDto[] = [
    {
      storeRequestID: 348,
      storeName: 'Antalya Kebab',
      businessTypeID: 20,
      outlets: [
        { storeOutletID: 1, outletName: 'Main Outlet', isActive: true },
        { storeOutletID: 2, outletName: 'Luqa', isActive: true },
        { storeOutletID: 3, outletName: 'Old', isActive: true, isDelete: true },
        { storeOutletID: 4, outletName: 'Off', isActive: false },
      ],
    },
    { storeRequestID: 355, storeName: 'markscafe', businessTypeID: 4, outlets: [{ storeOutletID: 1, isActive: true }] },
    { storeRequestID: 360, storeName: 'No branches', businessTypeID: 4, outlets: [] },
  ];

  it('gives one venue per active outlet, and one with outlet 0 for a store with none', () => {
    const venues = categoryVenues(stores);
    expect(venues.map(v => [v.storeRequestID, decodeMerchantId(v.merchant.id).outletID, v.soleOutlet])).toEqual([
      [348, 1, false],
      [348, 2, false],
      [355, 1, true],
      [360, 0, true],
    ]);
    expect(venues[1]).toMatchObject({ storeName: 'Antalya Kebab', outletName: 'Luqa' });
  });
});

describe('venueProducts', () => {
  const store = (businessTypeID: number): StoreWithProductsDto => ({
    storeRequestID: 1,
    businessTypeID,
    productsByCategory: [
      {
        categoryID: 5,
        products: [
          { productID: '10&&_a', productName: 'Doner', totalInventoryCount: 0, tags: [{ tagName: 'Doner Plates' }] },
          { productID: 11, productName: 'Switched off', isActiveOnSale: false, totalInventoryCount: 9 },
        ],
      },
      { categoryID: 6, products: [{ productID: '10&&_b', productName: 'Doner again', totalInventoryCount: 3 }] },
    ],
  });

  it('flattens every category, drops switched-off items and repeats, and keeps the out-of-stock', () => {
    const products = venueProducts(store(20), '20_1_1' as MerchantId);
    expect(products.map(p => [p.name, p.stock, p.tags])).toEqual([['Doner', 0, ['Doner Plates']]]);
  });
});

describe('retriesMainOutlet', () => {
  it('asks again with outlet 0 only for an empty single-outlet venue that asked a real outlet', () => {
    expect(retriesMainOutlet(0, { soleOutlet: true, outletID: 1 })).toBe(true);
    expect(retriesMainOutlet(0, { soleOutlet: false, outletID: 1 })).toBe(false);
    expect(retriesMainOutlet(0, { soleOutlet: true, outletID: 0 })).toBe(false);
    expect(retriesMainOutlet(3, { soleOutlet: true, outletID: 1 })).toBe(false);
  });
});
