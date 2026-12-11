import type { OptionGroupId, OptionId, ProductOptionGroup, RecipeIngredient } from '../../types';

/**
 * The ingredients a customer may leave out, as one optional block of
 * checkboxes ("Remove from Burger"), shaped like any other choice group so it
 * looks and behaves the same. Null when every ingredient is required.
 */
export function removalGroup(ingredients: readonly RecipeIngredient[], title: string): ProductOptionGroup | null {
  const removable = ingredients.filter(ingredient => !ingredient.isRequired);
  if (removable.length === 0) {
    return null;
  }
  return {
    id: 'recipe-removals' as OptionGroupId,
    name: title,
    minSelections: 0,
    maxSelections: removable.length,
    options: removable.map(ingredient => ({
      id: ingredient.id as OptionId,
      name: ingredient.name,
      priceDelta: 0,
      isAvailable: true,
    })),
  };
}
