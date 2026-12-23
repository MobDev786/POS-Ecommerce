import { apiSlice } from '../../../services/api';
import type { CatalogOutlets } from '../catalogFilter';
import type {
  CategoryId,
  Chain,
  ChainDetail,
  ChainId,
  Merchant,
  MerchantDetail,
  MerchantId,
  MerchantKind,
  Product,
  ProductId,
  ProductOptionGroup,
  Recipe,
} from '../../../types';

export type ProductDetail = {
  product: Product;
  optionGroups: readonly ProductOptionGroup[];
};

/** A store found by search: by its name, or because it sells matching items (listed). */
export type SearchStoreHit = { merchant: Merchant; products: readonly Product[] };

export type SearchResults = { stores: readonly SearchStoreHit[] };

/** One row of a category page: an active outlet of a store (outlet 0 for a store without any). */
export type CategoryVenue = {
  merchant: Merchant;
  storeRequestID: number;
  storeName: string;
  outletName: string;
  /** The store has at most one active outlet: an empty answer is asked again for outlet 0. */
  soleOutlet: boolean;
};

/** `full`: the whole menu, not just the first items (a tag is picked). */
export type VenueItemsArg = { merchantId: MerchantId; soleOutlet: boolean; full?: boolean };

/** A venue's first items, and its hours read from its catalogue when that loaded. */
export type VenueItems = {
  hours?: Pick<Merchant, 'isOpen' | 'closesAt' | 'opensAt' | 'opensToday'>;
  products: readonly Product[];
};

export const merchantsApi = apiSlice.injectEndpoints({
  endpoints: builder => ({
    getMerchants: builder.query<
      readonly Merchant[],
      { kind?: MerchantKind; categoryId?: CategoryId }
    >({
      query: params => ({ url: 'merchants', params }),
      providesTags: ['Merchant'],
    }),

    /** A category page's venues (GetAllStoresWithOutlets); items load per venue. */
    getCategoryVenues: builder.query<readonly CategoryVenue[], CategoryId | undefined>({
      query: categoryId => ({ url: 'category-venues', params: { categoryId } }),
      providesTags: ['Merchant'],
    }),

    /** One venue's first items. Never fails: a failed load is an empty list. */
    getVenueItems: builder.query<VenueItems, VenueItemsArg>({
      query: params => ({ url: 'venue-items', params }),
    }),

    getMerchant: builder.query<MerchantDetail, MerchantId>({
      query: id => ({ url: `merchants/${id}` }),
      providesTags: (_result, _error, id) => [{ type: 'Merchant', id }],
    }),

    getChains: builder.query<readonly Chain[], void>({
      query: () => ({ url: 'chains' }),
    }),

    getChain: builder.query<ChainDetail, ChainId>({
      query: id => ({ url: `chains/${id}` }),
    }),

    search: builder.query<SearchResults, string>({
      query: q => ({ url: 'search', params: { q } }),
    }),

    /**
     * The outlets with products matching a search (Storefront/SearchProducts),
     * in a listing's business types ("4,20"). Kept a minute, as on the web.
     * Never fails: a failed call reads as `available: false`.
     */
    getCatalogSearch: builder.query<CatalogOutlets, { search: string; types: string }>({
      query: params => ({ url: 'catalog/search', params }),
      keepUnusedDataFor: 60,
    }),

    /** The outlets with products carrying a tag (Storefront/GetOutletsByTag); as getCatalogSearch. */
    getCatalogTag: builder.query<CatalogOutlets, { tag: string; types: string }>({
      query: params => ({ url: 'catalog/tag', params }),
      keepUnusedDataFor: 60,
    }),

    getProduct: builder.query<ProductDetail, ProductId>({
      query: id => ({ url: `products/${id}` }),
    }),

    /** null for a plain product; the product screen then behaves as before. */
    getRecipe: builder.query<Recipe | null, ProductId>({
      query: id => ({ url: `products/${id}/recipe` }),
    }),
  }),
});

export const {
  useGetMerchantsQuery,
  useGetCategoryVenuesQuery,
  useGetCatalogSearchQuery,
  useGetCatalogTagQuery,
  useGetMerchantQuery,
  useGetChainsQuery,
  useGetChainQuery,
  useGetProductQuery,
  useGetRecipeQuery,
  useSearchQuery,
} = merchantsApi;
