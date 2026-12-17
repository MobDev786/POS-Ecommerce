import type { MerchantId, Product, ProductId, Recipe, RecipeIngredient } from '../../types';
import type { BasketLine } from '../basket/basketSlice';
import { buildRecipeAdd } from '../basket/recipeLines';
import { sameWord } from './menuMatcher';
import type { VoiceItem } from './voiceOrderTypes';

export type VoiceBasket = {
  /** The basket lines, recipe extras included, in the order they were said. */
  lines: BasketLine[];
  /** Names of items that can't be ordered now (gone from the menu, or a recipe that can't be made). */
  unavailable: string[];
};

const words = (text: string) => text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** The optional ingredient a spoken removal names ("onion" for "Onions"), if any. */
function ingredientFor(removal: string, ingredients: readonly RecipeIngredient[]): RecipeIngredient | undefined {
  const spoken = words(removal);
  return ingredients.find(
    ingredient =>
      !ingredient.isRequired && words(ingredient.name).some(name => spoken.some(word => sameWord(word, name))),
  );
}

/**
 * What of a spoken note the kitchen should read: the parts that name an
 * ingredient the recipe could not take out (a required one, "without bread").
 * A part that names nothing in the recipe was misheard ("without price") and
 * is dropped. With no ingredients to check against, all of it goes.
 */
function kitchenNotes(note: string | undefined, ingredients: readonly RecipeIngredient[], removedIds: readonly string[]): string[] {
  const parts = note ? note.split(', ') : [];
  if (ingredients.length === 0) {
    return parts;
  }
  return parts.filter(part => {
    const said = words(part);
    const named = ingredients.find(ingredient => words(ingredient.name).some(name => said.some(word => sameWord(word, name))));
    return named !== undefined && !removedIds.includes(named.id);
  });
}

/**
 * The voice order as basket lines, built from the menu as it is now (its
 * price, image and stock). A recipe item takes the removals that name one of
 * its optional ingredients, as the product screen would; a plain item's note,
 * and what a recipe item's note says that the recipe can't do, go to the
 * kitchen as the line's note.
 */
export function buildVoiceBasket(input: {
  items: readonly VoiceItem[];
  products: readonly Product[];
  /** Each item's recipe; null or missing for a plain product. */
  recipes: ReadonlyMap<ProductId, Recipe | null>;
  merchantId: MerchantId;
  siteHash: string;
  outletId: number;
}): VoiceBasket {
  const byId = new Map(input.products.map(product => [product.id, product]));
  const lines: BasketLine[] = [];
  const unavailable: string[] = [];

  for (const item of input.items) {
    if (item.quantity <= 0) {
      continue;
    }
    const product = item.productId ? byId.get(item.productId) : undefined;
    const recipe = product ? input.recipes.get(product.id) ?? null : null;
    if (!product || recipe?.isUnavailable) {
      unavailable.push(item.name);
      continue;
    }

    if (!recipe) {
      lines.push({
        productId: product.id,
        name: product.name,
        imageUrl: product.imageUrl,
        unitPrice: product.price,
        quantity: item.quantity,
        ...(item.note ? { optionsSummary: item.note } : {}),
        stock: product.stock,
        categoryId: product.categoryId,
      });
      continue;
    }

    const removals = item.removals ?? [];
    const removedIds = removals.flatMap(removal => ingredientFor(removal, recipe.ingredients)?.id ?? []);
    const { line, extraLines } = buildRecipeAdd({
      product,
      merchantId: input.merchantId,
      siteHash: input.siteHash,
      outletId: input.outletId,
      recipe,
      removedIds,
      extraIds: [],
      quantity: item.quantity,
    });
    const kitchen = kitchenNotes(item.note, recipe.ingredients, removedIds);
    if (kitchen.length > 0) {
      line.optionsSummary = [line.optionsSummary, ...kitchen].filter(Boolean).join(', ');
    }
    lines.push(line, ...extraLines);
  }

  return { lines, unavailable };
}
