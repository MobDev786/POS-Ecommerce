import { createSelector, createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { MerchantId, ProductId } from '../../types';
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
  /** A basket belongs to exactly one merchant; switching clears it. */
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
        line: BasketLine;
      }>,
    ) => {
      const { merchantId, merchantName, merchantImageUrl, line } = action.payload;

      // Ordering from a different merchant starts a fresh basket.
      if (state.merchantId && state.merchantId !== merchantId) {
        state.lines = [];
      }
      state.merchantId = merchantId;
      state.merchantName = merchantName;
      state.merchantImageUrl = merchantImageUrl;

      const existing = state.lines.find(
        l => l.productId === line.productId && l.optionsSummary === line.optionsSummary,
      );
      if (existing) {
        existing.quantity += line.quantity;
      } else {
        state.lines.push(line);
      }
    },

    recipeLineAdded: (
      state,
      action: PayloadAction<{
        merchantId: MerchantId;
        merchantName: string;
        merchantImageUrl: string;
        line: BasketLine;
        extraLines: BasketLine[];
      }>,
    ) => {
      const { merchantId, merchantName, merchantImageUrl, line, extraLines } = action.payload;

      if (state.merchantId && state.merchantId !== merchantId) {
        state.lines = [];
      }
      state.merchantId = merchantId;
      state.merchantName = merchantName;
      state.merchantImageUrl = merchantImageUrl;

      // Same product, outlet and removals is the same line; the new extras
      // add to the ones it already has, as on the web storefront.
      const existing = state.lines.find(l => lineKey(l) === lineKey(line));
      if (existing?.recipe && line.recipe) {
        existing.quantity += line.quantity;
        existing.recipe.extras = mergeRecipeExtras(existing.recipe.extras, line.recipe.extras);
        existing.recipe.correlationId = line.recipe.correlationId ?? existing.recipe.correlationId;
        existing.optionsSummary = recipeLineSummary(existing.recipe);
      } else {
        state.lines.push(line);
      }

      for (const extra of extraLines) {
        const same = state.lines.find(l => lineKey(l) === lineKey(extra));
        if (same) {
          same.quantity += extra.quantity;
        } else {
          state.lines.push(extra);
        }
      }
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
      if (state.lines.length === 0) {
        state.merchantId = null;
        state.merchantName = null;
        state.merchantImageUrl = null;
      }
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
      state.lines = lines;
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
} = basketSlice.actions;
export const basketReducer = basketSlice.reducer;

/* ------------------------------ selectors ------------------------------ */

type RootSlice = { basket: BasketState };

export const selectBasket = (state: RootSlice) => state.basket;
export const selectBasketLines = (state: RootSlice) => state.basket.lines;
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
