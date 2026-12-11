import { createSelector, createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { MerchantId, ProductId } from '../../types';
import { decodeMerchantId } from '../../services/remote/mappers/common';
import type { Money } from '../../utils/format';
import {
  lineKey,
  mergeRecipeExtras,
  recipeLineSummary,
  type RecipeExtraInfo,
  type RecipeLineInfo,
} from './recipeLines';

export type BasketLine = {
  productId: ProductId;
  name: string;
  imageUrl: string;
  /** Unit price *including* selected options, so totals are a simple sum. */
  unitPrice: Money;
  quantity: number;
  optionsSummary?: string;
  /** Units in stock when added; table orders report it in the sale payload. */
  stock?: number;
  /** Set on a recipe product's line: its key, removals and chosen extras. */
  recipe?: RecipeLineInfo;
  /** Set on an extra's own line, tying it to the recipe line it was chosen on. */
  recipeExtra?: RecipeExtraInfo;
  /** The product's category, which promotions can target. */
  categoryId?: string;
  /**
   * The store the line is ordered from. A basket can hold several stores, as
   * on the web; Place order makes one sale per store. Optional only so a line
   * built before it is stamped type-checks: the reducers always set it.
   */
  merchantId?: MerchantId;
  merchantName?: string;
  /** The store's siteHash; filled in later (useStoreSiteHashes) when unknown. */
  siteHash?: string;
};

/** One store's share of the basket. */
export type BasketStore = {
  merchantId: MerchantId;
  merchantName: string;
  siteHash?: string;
  outletId: number;
  lines: BasketLine[];
};

/**
 * When the order should arrive.
 *
 * `null` means as soon as possible, which is the default and what most orders
 * are — storing it as absence rather than as a magic string keeps "did they
 * choose a time" a single, obvious check everywhere it matters.
 */
export type DeliverySlot = { label: string; detail: string } | null;

export type BasketState = {
  /** The first line's store (null when empty); kept for single-store readers such as dine-in. */
  merchantId: MerchantId | null;
  merchantName: string | null;
  /** Kept so the order can carry it without re-fetching the merchant. */
  merchantImageUrl: string | null;
  lines: BasketLine[];
  deliveryFee: Money;
  scheduledFor: DeliverySlot;
};

const initialState: BasketState = {
  merchantId: null,
  merchantName: null,
  merchantImageUrl: null,
  lines: [],
  deliveryFee: 0,
  scheduledFor: null,
};

type StoreInfo = { merchantId: MerchantId; merchantName: string; merchantImageUrl?: string; siteHash?: string };

const stamp = (line: BasketLine, store: StoreInfo): BasketLine => ({
  ...line,
  merchantId: store.merchantId,
  merchantName: store.merchantName,
  siteHash: store.siteHash ?? line.siteHash,
});

/** Same line in the same store: product ids embed the store, lineKey adds options and recipes. */
const sameLine = (a: BasketLine, b: BasketLine) => a.merchantId === b.merchantId && lineKey(a) === lineKey(b);

/** The basket-level store fields follow the first line. */
function syncStore(state: BasketState, image?: { merchantId: MerchantId; url: string }) {
  const first = state.lines[0];
  if (!first) {
    state.merchantId = null;
    state.merchantName = null;
    state.merchantImageUrl = null;
    return;
  }
  if (state.merchantId !== first.merchantId) {
    state.merchantImageUrl = image && image.merchantId === first.merchantId ? image.url : null;
  } else if (image && image.merchantId === first.merchantId) {
    state.merchantImageUrl = image.url;
  }
  state.merchantId = first.merchantId ?? null;
  state.merchantName = first.merchantName ?? null;
}

/** Lines saved before they carried a store take the basket's (persist migration). */
export function migrateBasket(state: BasketState): BasketState {
  if (!state || !Array.isArray(state.lines) || !state.merchantId) {
    return state;
  }
  return {
    ...state,
    lines: state.lines.map(line =>
      line.merchantId
        ? line
        : { ...line, merchantId: state.merchantId ?? undefined, merchantName: state.merchantName ?? undefined },
    ),
  };
}

/** The basket grouped by store, in the order the stores were first added. */
export function basketStores(lines: readonly BasketLine[]): BasketStore[] {
  const stores = new Map<string, BasketStore>();
  for (const line of lines) {
    const merchantId = (line.merchantId ?? '') as MerchantId;
    let store = stores.get(merchantId);
    if (!store) {
      store = {
        merchantId,
        merchantName: line.merchantName ?? '',
        siteHash: line.siteHash,
        outletId: decodeMerchantId(merchantId).outletID,
        lines: [],
      };
      stores.set(merchantId, store);
    }
    store.siteHash = store.siteHash || line.siteHash;
    store.lines.push(line);
  }
  return [...stores.values()];
}

const basketSlice = createSlice({
  name: 'basket',
  initialState,
  reducers: {
    lineAdded: (
      state,
      action: PayloadAction<{
        merchantId: MerchantId;
        merchantName: string;
        merchantImageUrl: string;
        siteHash?: string;
        line: BasketLine;
      }>,
    ) => {
      const { merchantId, merchantImageUrl } = action.payload;
      // Another store's item joins the basket, as on the web.
      const line = stamp(action.payload.line, action.payload);
      const existing = state.lines.find(
        l =>
          l.merchantId === merchantId &&
          l.productId === line.productId &&
          l.optionsSummary === line.optionsSummary,
      );
      if (existing) {
        existing.quantity += line.quantity;
        existing.siteHash = existing.siteHash || line.siteHash;
      } else {
        state.lines.push(line);
      }
      syncStore(state, { merchantId, url: merchantImageUrl });
    },

    recipeLineAdded: (
      state,
      action: PayloadAction<{
        merchantId: MerchantId;
        merchantName: string;
        merchantImageUrl: string;
        siteHash?: string;
        line: BasketLine;
        extraLines: BasketLine[];
      }>,
    ) => {
      const { merchantId, merchantImageUrl } = action.payload;
      const line = stamp(action.payload.line, action.payload);
      const extraLines = action.payload.extraLines.map(extra => stamp(extra, action.payload));

      // Same product, outlet and removals is the same line; the new extras
      // add to the ones it already has, as on the web storefront.
      const existing = state.lines.find(l => sameLine(l, line));
      if (existing?.recipe && line.recipe) {
        existing.quantity += line.quantity;
        existing.recipe.extras = mergeRecipeExtras(existing.recipe.extras, line.recipe.extras);
        existing.recipe.correlationId = line.recipe.correlationId ?? existing.recipe.correlationId;
        existing.optionsSummary = recipeLineSummary(existing.recipe);
      } else {
        state.lines.push(line);
      }

      for (const extra of extraLines) {
        const same = state.lines.find(l => sameLine(l, extra));
        if (same) {
          same.quantity += extra.quantity;
        } else {
          state.lines.push(extra);
        }
      }
      syncStore(state, { merchantId, url: merchantImageUrl });
    },

    /**
     * With `key` (see lineKey) it changes exactly that line; without, the
     * first line of the product, as before recipes existed. A recipe line
     * taken out takes its extras with it.
     */
    lineQuantityChanged: (
      state,
      action: PayloadAction<{ productId: ProductId; quantity: number; key?: string }>,
    ) => {
      const { productId, quantity, key } = action.payload;
      const matches = (l: BasketLine) =>
        key !== undefined ? lineKey(l) === key : l.productId === productId && !l.recipeExtra;

      if (quantity <= 0) {
        state.lines = state.lines.filter(l => !matches(l));
        const recipeKeys = new Set(state.lines.flatMap(l => (l.recipe ? [l.recipe.key] : [])));
        state.lines = state.lines.filter(l => !l.recipeExtra || recipeKeys.has(l.recipeExtra.parentKey));
      } else {
        const line = state.lines.find(matches);
        if (line) {
          line.quantity = quantity;
        }
      }
      syncStore(state);
    },

    deliverySlotChosen: (state, action: PayloadAction<DeliverySlot>) => {
      state.scheduledFor = action.payload;
    },

    /** Swaps the whole basket at once, e.g. re-keyed to a table's menu. */
    basketReplaced: (
      state,
      action: PayloadAction<{
        merchantId: MerchantId;
        merchantName: string;
        merchantImageUrl: string;
        siteHash?: string;
        lines: BasketLine[];
      }>,
    ) => {
      const { merchantId, merchantName, merchantImageUrl, lines } = action.payload;
      if (lines.length === 0) {
        return { ...initialState, scheduledFor: state.scheduledFor };
      }
      state.merchantId = merchantId;
      state.merchantName = merchantName;
      state.merchantImageUrl = merchantImageUrl;
      state.lines = lines.map(line => stamp(line, action.payload));
    },

    /** One store's lines leave the basket: its order was placed. */
    storeLinesRemoved: (state, action: PayloadAction<{ merchantId: MerchantId }>) => {
      state.lines = state.lines.filter(line => line.merchantId !== action.payload.merchantId);
      syncStore(state);
    },

    /** A not-accepted order's lines go back, next to what is there (the web's addToCart). */
    linesRestored: (state, action: PayloadAction<{ lines: BasketLine[] }>) => {
      for (const line of action.payload.lines) {
        const same = state.lines.find(l => sameLine(l, line));
        if (same) {
          same.quantity += line.quantity;
        } else {
          state.lines.push({ ...line });
        }
      }
      syncStore(state);
    },

    storeSiteHashResolved: (state, action: PayloadAction<{ merchantId: MerchantId; siteHash: string }>) => {
      for (const line of state.lines) {
        if (line.merchantId === action.payload.merchantId) {
          line.siteHash = action.payload.siteHash;
        }
      }
    },

    /**
     * The menu's current prices, as the web applies them when the pre-order
     * check finds a change. Extras keep their recipe price, and lines priced
     * with product options keep theirs (see menuCheck).
     */
    linePricesUpdated: (state, action: PayloadAction<{ prices: Partial<Record<ProductId, Money>> }>) => {
      for (const line of state.lines) {
        const price = action.payload.prices[line.productId];
        if (price !== undefined && !line.recipeExtra && (line.recipe || !line.optionsSummary)) {
          line.unitPrice = price;
        }
      }
    },

    basketCleared: () => initialState,
  },
});

export const {
  lineAdded,
  recipeLineAdded,
  lineQuantityChanged,
  deliverySlotChosen,
  basketReplaced,
  linePricesUpdated,
  basketCleared,
  storeLinesRemoved,
  linesRestored,
  storeSiteHashResolved,
} = basketSlice.actions;
export const basketReducer = basketSlice.reducer;

/* ------------------------------ selectors ------------------------------ */

type RootSlice = { basket: BasketState };

export const selectBasket = (state: RootSlice) => state.basket;
export const selectBasketLines = (state: RootSlice) => state.basket.lines;
export const selectBasketStores = createSelector([selectBasketLines], lines => basketStores(lines));
/** Coalesced, because a basket persisted before this field existed has none. */
export const selectDeliverySlot = (state: RootSlice): DeliverySlot =>
  state.basket.scheduledFor ?? null;

/**
 * Memoised so the floating basket bar only re-renders when the numbers it
 * shows actually change, not on every unrelated store update.
 */
/**
 * Quantity per product id. Menu and grocery lists read this one memoised map
 * rather than each row scanning the basket, so adding an item re-renders only
 * the rows whose own number changed.
 */
export const selectBasketQuantities = createSelector([selectBasketLines], lines =>
  lines.reduce<Record<string, number>>((acc, line) => {
    // An extra was chosen on a recipe, not added from its own menu row.
    if (line.recipeExtra) {
      return acc;
    }
    acc[line.productId] = (acc[line.productId] ?? 0) + line.quantity;
    return acc;
  }, {}),
);

export const selectBasketSummary = createSelector([selectBasket], basket => {
  const itemCount = basket.lines.reduce((sum, line) => sum + line.quantity, 0);
  const subtotal = basket.lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0);
  return {
    itemCount,
    subtotal,
    total: subtotal + (itemCount > 0 ? basket.deliveryFee : 0),
    isEmpty: itemCount === 0,
    merchantName: basket.merchantName,
  };
});
