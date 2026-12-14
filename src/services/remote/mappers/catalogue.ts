import type {
  MenuSection,
  Merchant,
  MerchantDetail,
  MerchantId,
  Product,
  ProductId,
  SectionId,
} from '../../../types';
import type { ProductCategoryDto, ProductDto, StoreWithProductsDto } from '../dto';
import { PRODUCT_PLACEHOLDER_IMAGE } from '../staticContent';
import { encodeProductId, text, toMoney, stripIdSuffix } from './common';
import { outletCoordinates } from './dineIn';
import { kindForBusinessType, mapOutletToMerchant } from './stores';
import { t } from '../../../i18n/setup';

/**
 * Maps a store's catalogue into the menu the merchant screen renders.
 *
 * The backend groups products by category and pages them; the app models the
 * same thing as menu sections, so the mapping is one-to-one and the screen's
 * tabs keep working unchanged.
 */

const isSellable = (product: ProductDto) =>
  product.isActiveOnSale !== false && Number(product.totalInventoryCount ?? 0) > 0;

export function mapProduct(
  product: ProductDto,
  merchantId: MerchantId,
  isPopular = false,
  categoryID?: number | string,
): Product {
  const category = product.categoryID ?? categoryID;
  return {
    // Bare id: the backend's suffix changes per fetch, the product does not.
    id: encodeProductId(merchantId, stripIdSuffix(product.productID ?? '')) as ProductId,
    merchantId,
    name: text(product.productName, t('app.fallback.item')),
    description: product.brandName ? t('app.fallback.byBrand', { brand: text(product.brandName) }) : '',
    imageUrl: text(product.thumbnailURL, text(product.imageURL, PRODUCT_PLACEHOLDER_IMAGE)),
    price: toMoney(product.retailPrice),
    isPopular,
    stock: Number(product.totalInventoryCount ?? 0) || 0,
    categoryId: category != null && category !== '' ? stripIdSuffix(category) : undefined,
    tags: (product.tags ?? []).map(tag => text(tag.tagName)).filter(Boolean),
  };
}

const sectionFrom = (
  category: ProductCategoryDto,
  merchantId: MerchantId,
  index: number,
): MenuSection => ({
  id: String(category.categoryID ?? `section-${index}`) as SectionId,
  name: text(category.categoryName, 'Menu'),
  products: (category.products ?? [])
    .filter(isSellable)
    .map(product => mapProduct(product, merchantId, false, category.categoryID)),
});

export function mapStoreToMerchantDetail(
  store: StoreWithProductsDto,
  merchantId: MerchantId,
  outletID: number,
): MerchantDetail {
  const outlet =
    (store.outlets ?? []).find(item => Number(item.storeOutletID) === outletID) ??
    (store.outlets ?? [])[0] ??
    // GetAllStoresWithProducts sends no outlets list: the asked outlet's id
    // still picks its own opening hours out of outletTimings.
    { storeOutletID: outletID };

  const merchant: Merchant = mapOutletToMerchant(store, outlet);
  const sections = (store.productsByCategory ?? [])
    .map((category, index) => sectionFrom(category, merchantId, index))
    .filter(section => section.products.length > 0);

  // "Most ordered" is not ranked by the API yet, so the first section's
  // opening items stand in for it rather than inventing an order.
  const popular = sections[0]?.products.slice(0, 6) ?? [];

  return {
    merchant: { ...merchant, id: merchantId },
    offers: [],
    popular,
    sections,
    acceptsReservations: kindForBusinessType(store.businessTypeID) === 'restaurant',
    supportsPickup: true,
    pickupMinMinutes: 10,
    pickupMaxMinutes: 25,
    address: text(outlet.storeAddress, text(outlet.storeCityName)),
    siteHash: text(store.siteHash) || undefined,
    // The store's own position (storeInfo), else its outlet row's.
    coordinates: outletCoordinates(store.storeInfo ?? {}) ?? outletCoordinates(outlet),
  };
}

/** True while more catalogue pages remain for this outlet. */
export const hasMoreProducts = (store: StoreWithProductsDto | undefined): boolean =>
  Boolean(store?.hasMoreProducts);

/**
 * Joins the pages of one outlet's catalogue into a single store record.
 * A category that spans pages becomes one section, in first-seen order; the
 * last page decides whether more remain.
 */
export function mergeCataloguePages(pages: readonly StoreWithProductsDto[]): StoreWithProductsDto {
  const categories = new Map<string, ProductCategoryDto>();

  for (const page of pages) {
    for (const category of page.productsByCategory ?? []) {
      const key = String(category.categoryID ?? category.categoryName ?? '');
      const existing = categories.get(key);
      if (existing) {
        existing.products = [...(existing.products ?? []), ...(category.products ?? [])];
      } else {
        categories.set(key, { ...category, products: [...(category.products ?? [])] });
      }
    }
  }

  return {
    ...pages[0],
    productsByCategory: [...categories.values()],
    hasMoreProducts: pages[pages.length - 1]?.hasMoreProducts ?? false,
  };
}
