import { outletCoordinates, resolveRestaurant } from '../src/services/remote/mappers/dineIn';
import type { TableLink } from '../src/features/dineIn/tableLink';

const LINK: TableLink = { storeId: 351, outletId: 1, businessTypeId: 4, tableId: 39, floorId: 20 };

const STORES = [
  { storeRequestID: 12, storeName: 'Other', businessTypeID: 20, outlets: [{ storeOutletID: 1 }] },
  {
    storeRequestID: 351,
    storeName: 'mc',
    businessTypeID: 4,
    outlets: [
      { storeOutletID: 2, outletName: 'Kickstart' },
      { storeOutletID: 1, outletName: 'Main Outlet', latitude: '35.9', longitude: '14.5' },
    ],
  },
];

describe('resolveRestaurant', () => {
  it('finds the store and the outlet the link names', () => {
    expect(resolveRestaurant(STORES, LINK)).toEqual({
      merchantId: '4.351.1',
      storeRequestID: 351,
      outletId: 1,
      businessTypeId: 4,
      restaurantName: 'mc',
      coordinates: { latitude: 35.9, longitude: 14.5 },
    });
  });

  it('groups a flat list of outlet rows by store', () => {
    const rows = [
      { storeRequestID: 351, storeName: 'mc', businessTypeID: 4, storeOutletID: '2&&_x' },
      { storeRequestID: 351, storeName: 'mc', businessTypeID: 4, storeOutletID: '1&&_y' },
    ];
    expect(resolveRestaurant(rows, LINK)).toMatchObject({ merchantId: '4.351.1', outletId: 1 });
  });

  it('takes the first outlet when the link names none', () => {
    expect(resolveRestaurant(STORES, { ...LINK, outletId: 0 })).toMatchObject({ outletId: 2 });
  });

  it("uses the store's business type when the link has none", () => {
    expect(resolveRestaurant(STORES, { ...LINK, businessTypeId: 0 })).toMatchObject({
      businessTypeId: 4,
      merchantId: '4.351.1',
    });
  });

  it('reports a store it cannot find', () => {
    expect(() => resolveRestaurant(STORES, { ...LINK, storeId: 999 })).toThrow(
      "We couldn't find the restaurant for this link. It may be old or mistyped.",
    );
  });

  it('reports an outlet the store does not have', () => {
    expect(() => resolveRestaurant(STORES, { ...LINK, outletId: 7 })).toThrow(
      'This restaurant has no outlet with id 7.',
    );
  });
});

describe('outletCoordinates', () => {
  it('reads string coordinates', () => {
    expect(outletCoordinates({ latitude: '35.9', longitude: '14.5' })).toEqual({
      latitude: 35.9,
      longitude: 14.5,
    });
  });

  it('accepts the short spellings', () => {
    expect(outletCoordinates({ lat: 35.9, lng: 14.5 })).toEqual({ latitude: 35.9, longitude: 14.5 });
  });

  it.each([
    [{}],
    [{ lat: 0, lng: 0 }],
    [{ latitude: 95, longitude: 14.5 }],
    [{ latitude: 'x', longitude: 14.5 }],
  ])('treats %p as no coordinates', outlet => {
    expect(outletCoordinates(outlet)).toBeNull();
  });
});
