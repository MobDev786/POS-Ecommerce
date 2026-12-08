import { decodeProductId, encodeProductId, stripIdSuffix } from '../../services/remote/mappers/common';
import type { MerchantId, Product, ProductId, Recipe } from '../../types';
import type { Money } from '../../utils/format';
import type { BasketLine } from './basketSlice';
import { t } from '../../i18n/setup';

/**
 * Recipe products in the basket, built the way the web storefront builds them
 * so the POS sees the same order from both: one line for the recipe (keyed by
 * product, outlet and the ingredients taken out), plus one line per extra,
 * tied to it by a correlation id hashed from that key.
 */

/** An extra chosen on a recipe line; ids are kept as the backend sent them. */
export type SelectedRecipeExtra = {
  productId: string;
  name: string;
  recipeExtraItemId: string;
  quantity: number;
  extraPrice: Money;
  price: Money;
};

export type RecipeLineInfo = {
  key: string;
  /** null when nothing was removed or added: the POS sees a plain line. */
  correlationId: number | null;
  /** recipeIngredientID as received. */
  removedIngredientIds: string[];
  /** For the summary; same order as the ids. */
  removedIngredientNames: string[];
  extras: SelectedRecipeExtra[];
};

export type RecipeExtraInfo = {
  parentKey: string;
  correlationId: number | null;
  recipeExtraItemId: string;
};

/** The web's hash of a recipe line key. Must stay byte-for-byte the same. */
export function recipeCorrelationId(key: string): number {
  let hash = 7;
  for (const char of key) {
    // Unsigned 32-bit overflow, as the web does it.
    // eslint-disable-next-line no-bitwise
    hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  }
  return 10_000_000 + (hash % 89_999_999);
}

export function recipeLineKey(
  productId: ProductId,
  siteHash: string,
  outletId: number | string,
  removedIngredientIds: readonly string[],
): string {
  const base = `${stripIdSuffix(decodeProductId(productId).productID)}@${siteHash}:${stripIdSuffix(outletId)}`;
  const removed = removedIngredientIds.map(stripIdSuffix).sort();
  return removed.length > 0 ? `${base}::${removed.join('|')}` : base;
}

export function recipeSummary(
  extras: readonly { name: string }[],
  removed: readonly { name: string }[],
): string {
  return [
    ...extras.map(extra => `+ ${extra.name}`),
    ...removed.map(ingredient => t('app.fallback.withoutIngredient', { ingredient: ingredient.name.toLowerCase() })),
  ].join(', ');
}

/** Identity of a basket line: what a quantity change or a list key points at. */
export function lineKey(line: BasketLine): string {
  if (line.recipe) {
    return `r:${line.recipe.key}`;
  }
  if (line.recipeExtra) {
    return `x:${line.recipeExtra.parentKey}:${stripIdSuffix(decodeProductId(line.productId).productID)}`;
  }
  return `p:${line.productId}|${line.optionsSummary ?? ''}`;
}

/** What a recipe line shows under its name; undefined when nothing changed. */
export const recipeLineSummary = (recipe: RecipeLineInfo): string | undefined =>
  recipeSummary(
    recipe.extras,
    recipe.removedIngredientNames.map(name => ({ name })),
  ) || undefined;

/** Merges extras chosen again into a line's extras, adding quantities. */
export function mergeRecipeExtras(
  existing: readonly SelectedRecipeExtra[],
  added: readonly SelectedRecipeExtra[],
): SelectedRecipeExtra[] {
  const merged = existing.map(extra => ({ ...extra }));
  for (const extra of added) {
    const same = merged.find(
      candidate => stripIdSuffix(candidate.recipeExtraItemId) === stripIdSuffix(extra.recipeExtraItemId),
    );
    if (same) {
      same.quantity += extra.quantity;
    } else {
      merged.push({ ...extra });
    }
  }
  return merged;
}

/**
 * The customer's choices on the product screen, as the lines to add. Choices
 * the recipe does not allow (a required ingredient, an unavailable or unknown
 * extra) are dropped rather than trusted.
 */
export function buildRecipeAdd(input: {
  product: Product;
  merchantId: MerchantId;
  siteHash: string;
  outletId: number;
  recipe: Recipe;
  removedIds: readonly string[];
  extraIds: readonly string[];
  quantity: number;
}): { line: BasketLine; extraLines: BasketLine[] } {
  const { product, merchantId, siteHash, outletId, recipe, quantity } = input;

  const removed = recipe.ingredients.filter(
    ingredient => !ingredient.isRequired && input.removedIds.includes(ingredient.id),
  );
  const chosen = recipe.extraGroups
    .flatMap(group => group.options)
    .filter(option => option.isAvailable && input.extraIds.includes(option.id));

  const key = recipeLineKey(product.id, siteHash, outletId, removed.map(ingredient => ingredient.id));
  const correlationId = removed.length > 0 || chosen.length > 0 ? recipeCorrelationId(key) : null;

  const info: RecipeLineInfo = {
    key,
    correlationId,
    removedIngredientIds: removed.map(ingredient => ingredient.id),
    removedIngredientNames: removed.map(ingredient => ingredient.name),
    extras: chosen.map(option => ({
      productId: option.productId,
      name: option.name,
      recipeExtraItemId: option.id,
      quantity,
      extraPrice: option.extraPrice,
      price: option.price,
    })),
  };

  const line: BasketLine = {
    productId: product.id,
    name: product.name,
    imageUrl: product.imageUrl,
    // Extras are charged on their own lines.
    unitPrice: product.price,
    quantity,
    stock: product.stock,
    categoryId: product.categoryId,
    recipe: info,
  };
  const summary = recipeLineSummary(info);
  if (summary) {
    line.optionsSummary = summary;
  }

  const extraLines = chosen.map<BasketLine>(option => ({
    productId: encodeProductId(merchantId, stripIdSuffix(option.productId)) as ProductId,
    name: option.name,
    imageUrl: option.imageUrl,
    unitPrice: option.price,
    quantity,
    recipeExtra: { parentKey: key, correlationId, recipeExtraItemId: option.id },
  }));

  return { line, extraLines };
}
