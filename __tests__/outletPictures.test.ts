import { withOutletPictures } from '../src/services/remote/mappers/stores';
import type { Merchant, MerchantId } from '../src/types';

const merchant = { id: '20.348.2' as MerchantId, name: 'Antalya', imageUrl: '' } as Merchant;

const STORES = [
  {
    storeRequestID: 348,
    outlets: [
      { storeOutletID: 1, outletImageURL: 'https://img/cover-1.jpg', outletThumbnailURL: 'https://img/thumb-1.jpg' },
      { storeOutletID: 2, outletImageURL: 'https://img/cover-2.jpg', outletThumbnailURL: 'https://img/thumb-2.jpg' },
    ],
  },
];

describe("withOutletPictures (an outlet page's header pictures, from GetAllStoresWithOutlets)", () => {
  it("gives the outlet page its own outlet's cover and thumbnail", () => {
    expect(withOutletPictures(merchant, STORES, 348, 2)).toMatchObject({
      imageUrl: 'https://img/cover-2.jpg',
      logoUrl: 'https://img/thumb-2.jpg',
    });
  });

  it('leaves the merchant as it was when the outlet is not listed, or has no pictures', () => {
    expect(withOutletPictures(merchant, STORES, 348, 9)).toEqual(merchant);
    expect(withOutletPictures(merchant, STORES, 999, 2)).toEqual(merchant);
    const bare = [{ storeRequestID: 348, outlets: [{ storeOutletID: 2, outletImageURL: '', outletThumbnailURL: '' }] }];
    expect(withOutletPictures(merchant, bare, 348, 2)).toEqual(merchant);
  });
});
