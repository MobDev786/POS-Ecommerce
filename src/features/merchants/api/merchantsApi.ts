import { apiSlice } from '../../../services/api';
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

/** An item found by search, with the outlet that sells it. */
export type SearchHit = { product: Product; merchant: Merchant };

export type SearchResults = {
  merchants: readonly Merchant[];
  products: readonly SearchHit[];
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
  useGetMerchantQuery,
  useGetChainsQuery,
  useGetChainQuery,
  useGetProductQuery,
  useGetRecipeQuery,
  useSearchQuery,
} = merchantsApi;
