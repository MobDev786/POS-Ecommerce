import type { Recipe, RecipeExtraGroup } from '../../../types';
import type { Money } from '../../../utils/format';
import type { RecipeDto } from '../dto';
import { stripIdSuffix, text, toMoney } from './common';

const byDisplayOrder = (a: { displayOrder?: number }, b: { displayOrder?: number }) =>
  (a.displayOrder ?? 0) - (b.displayOrder ?? 0);

/**
 * The storefront's recipe, the way the web storefront reads it: an extra
 * with no extra price costs its own menu price, a group with no limit is
 * unlimited, and a missing required ingredient makes the item unorderable.
 * Ids stay as received, because the order sends them back.
 */
export function mapRecipe(
  dto: RecipeDto | null | undefined,
  menuPriceOf: (bareProductId: string) => Money | undefined,
): Recipe | null {
  if (!dto) {
    return null;
  }

  const ingredients = (dto.ingredients ?? []).map(ingredient => ({
    id: String(ingredient.recipeIngredientID ?? ''),
    name: text(ingredient.productName),
    isRequired: Boolean(ingredient.isRequired),
    inStock: Number(ingredient.currentInventory ?? 0) > 0,
  }));

  const extraGroups: RecipeExtraGroup[] = [...(dto.extraGroups ?? [])]
    .sort(byDisplayOrder)
    .map(group => ({
      id: String(group.recipeExtraGroupID ?? ''),
      name: text(group.groupName),
      max: Number(group.maxSelect ?? 0) > 0 ? Number(group.maxSelect) : Infinity,
      options: [...(group.items ?? [])].sort(byDisplayOrder).map(item => {
        const productId = String(item.productID ?? '');
        const extraPrice = toMoney(item.extraPrice);
        return {
          id: String(item.recipeExtraItemID ?? ''),
          productId,
          name: text(item.productName),
          extraPrice,
          price: extraPrice > 0 ? extraPrice : menuPriceOf(stripIdSuffix(productId)) ?? 0,
          imageUrl: item.imageURL ?? '',
          isAvailable: Number(item.currentInventory ?? 0) > 0,
        };
      }),
    }));

  if (ingredients.length === 0 && extraGroups.length === 0) {
    return null;
  }

  return {
    ingredients,
    extraGroups,
    isUnavailable: ingredients.some(ingredient => ingredient.isRequired && !ingredient.inStock),
  };
}
