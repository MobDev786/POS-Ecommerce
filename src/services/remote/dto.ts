import type { OutletTimingsEntry } from '../../features/checkout/openingHours';
/**
 * The backend's own shapes, as received.
 *
 * Fields are optional because the storefront endpoints omit rather than null
 * what a store has not filled in. Nothing outside `mappers/` may import these
 * — screens only ever see the domain types in `src/types`.
 */

export type OutletDto = {
  storeOutletID?: number | string;
  outletName?: string;
  storeAddress?: string;
  storeCityName?: string;
  zipCode?: string;
  phone?: string;
  email?: string;
  isActive?: boolean;
  isDelete?: boolean;
  /*
   * Coordinates are coming from the backend under names not yet fixed; the
   * dine-in mapper accepts each of these spellings.
   */
  latitude?: number | string;
  lat?: number | string;
  longitude?: number | string;
  lng?: number | string;
  long?: number | string;
  /** The outlet's cover picture (GetAllStoresWithOutlets); empty when none was uploaded. */
  outletImageURL?: string;
  /** The outlet's small square picture, shown as its logo; empty when none. */
  outletThumbnailURL?: string;
};

export type StoreDto = {
  storeRequestID?: number | string;
  storeID?: number | string;
  storeName?: string;
  storeURL?: string;
  siteHash?: string;
  businessTypeID?: number;
  totalOutlets?: number;
  outlets?: OutletDto[];
  /** Per outlet opening hours (GetAllStoresWithProducts; read where present). */
  outletTimings?: OutletTimingsEntry[];
};

/** One entry of Storefront/GetDishCategories. */
export type DishCategoryDto = {
  name?: string;
  storeCount?: number | string;
  productCount?: number | string;
  photo?: string;
};

/** One entry of Storefront/GetBusinessTypes. */
export type BusinessTypeDto = {
  id?: number;
  label?: string;
};

export type ProductTagDto = {
  tagName?: string;
};

export type ProductDto = {
  productID?: number | string;
  productName?: string;
  brandName?: string;
  retailPrice?: number | string;
  thumbnailURL?: string;
  imageURL?: string;
  storeOutletID?: number | string;
  totalInventoryCount?: number | string;
  isActiveOnSale?: boolean;
  tags?: ProductTagDto[];
  categoryID?: number | string;
  /** The product's tax, as the POS keeps it; retailPrice is net of it. */
  taxID?: string;
  taxName?: string;
  taxPercent?: number | string;
  isTaxInclusive?: boolean;
  priceInclTax?: number | string;
  /** A product's sizes ("Regular", "Large"), each a product of its own. */
  variants?: ProductDto[];
  variantName?: string;
};

export type ProductCategoryDto = {
  categoryID?: number | string;
  categoryName?: string;
  products?: ProductDto[];
};

export type StoreWithProductsDto = StoreDto & {
  /** The same catalogue, uncategorised; variants hang under their product. */
  products?: ProductDto[];
  /** The store's own record, with its position (latitude / longitude). */
  storeInfo?: OutletDto;
  productsByCategory?: ProductCategoryDto[];
  hasMoreProducts?: boolean;
};

export type StoresWithProductsDto = {
  stores?: StoreWithProductsDto[];
};

export type LoginDto = {
  token?: string;
  userID?: number | string;
  userName?: string;
  userEmail?: string;
  roleName?: string;
  businessTypeID?: number;
};

export type RecipeIngredientDto = {
  recipeIngredientID?: string;
  productID?: string;
  productName?: string;
  quantity?: string;
  unit?: string;
  isRequired?: boolean;
  currentInventory?: number;
  imageURL?: string;
};

export type RecipeExtraItemDto = {
  recipeExtraItemID?: string;
  productID?: string;
  productName?: string;
  quantity?: string;
  unit?: string;
  extraPrice?: string | number;
  displayOrder?: number;
  currentInventory?: number;
  imageURL?: string;
};

export type RecipeExtraGroupDto = {
  recipeExtraGroupID?: string;
  groupName?: string;
  maxSelect?: number;
  displayOrder?: number;
  items?: RecipeExtraItemDto[];
};

/** Storefront/GetRecipeByProductID; `data` is null for a plain product. */
export type RecipeDto = {
  recipeID?: string;
  productID?: string;
  recipeName?: string;
  instructions?: string;
  isRemove?: boolean;
  imageURL?: string;
  ingredients?: RecipeIngredientDto[];
  extraGroups?: RecipeExtraGroupDto[];
  relatedProducts?: unknown[];
};
