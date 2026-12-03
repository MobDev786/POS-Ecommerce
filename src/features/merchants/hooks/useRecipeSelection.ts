import { useCallback, useMemo, useState } from 'react';
import type {
  OptionGroupId,
  OptionId,
  ProductOption,
  ProductOptionGroup,
  Recipe,
  RecipeExtraGroup,
  RecipeExtraOption,
  RecipeIngredient,
} from '../../../types';
import type { Money } from '../../../utils/format';

/** Chosen extra ids per extra group id. */
export type ExtraPicks = Record<string, readonly string[]>;

/** Only optional ingredients can be taken out; required ones stay. */
export function toggleIngredient(removed: readonly string[], ingredient: RecipeIngredient): string[] {
  if (ingredient.isRequired) {
    return [...removed];
  }
  return removed.includes(ingredient.id)
    ? removed.filter(id => id !== ingredient.id)
    : [...removed, ingredient.id];
}

/**
 * As on the web: a group of 1 swaps its pick, a larger group toggles up to its
 * limit, and an out-of-stock extra can't be picked. Extras are always optional.
 */
export function toggleExtra(
  picks: ExtraPicks,
  group: RecipeExtraGroup,
  option: RecipeExtraOption,
): ExtraPicks {
  if (!option.isAvailable) {
    return picks;
  }
  const picked = picks[group.id] ?? [];
  if (picked.includes(option.id)) {
    return { ...picks, [group.id]: picked.filter(id => id !== option.id) };
  }
  if (group.max === 1) {
    return { ...picks, [group.id]: [option.id] };
  }
  if (picked.length >= group.max) {
    return picks;
  }
  return { ...picks, [group.id]: [...picked, option.id] };
}

export function recipeUnitPrice(productPrice: Money, recipe: Recipe, picks: ExtraPicks): Money {
  return recipe.extraGroups.reduce(
    (sum, group) =>
      sum +
      group.options
        .filter(option => (picks[group.id] ?? []).includes(option.id))
        .reduce((groupSum, option) => groupSum + option.price, 0),
    productPrice,
  );
}

/** An extra group in the shape OptionGroupBlock draws. */
export function toOptionGroup(group: RecipeExtraGroup): ProductOptionGroup {
  return {
    id: group.id as OptionGroupId,
    name: group.name,
    minSelections: 0,
    maxSelections: group.max,
    options: group.options.map<ProductOption>(option => ({
      id: option.id as OptionId,
      name: option.name,
      priceDelta: option.price,
      isAvailable: option.isAvailable,
    })),
  };
}

/** The product screen's recipe choices: ingredients taken out, extras picked. */
export function useRecipeSelection(recipe: Recipe | null | undefined, productPrice: Money) {
  const [removedIds, setRemovedIds] = useState<string[]>([]);
  const [picks, setPicks] = useState<ExtraPicks>({});

  const optionGroups = useMemo(() => (recipe?.extraGroups ?? []).map(toOptionGroup), [recipe]);

  const toggleRemoved = useCallback(
    (ingredient: RecipeIngredient) => setRemovedIds(current => toggleIngredient(current, ingredient)),
    [],
  );

  // OptionGroupBlock hands back its own shapes; find the recipe's by id.
  const togglePick = useCallback(
    (group: ProductOptionGroup, option: ProductOption) => {
      const recipeGroup = recipe?.extraGroups.find(candidate => candidate.id === group.id);
      const recipeOption = recipeGroup?.options.find(candidate => candidate.id === option.id);
      if (recipeGroup && recipeOption) {
        setPicks(current => toggleExtra(current, recipeGroup, recipeOption));
      }
    },
    [recipe],
  );

  return {
    removedIds,
    /** The picks typed the way OptionGroupBlock reads them. */
    picks: picks as Record<string, readonly OptionId[]>,
    extraIds: useMemo(() => Object.values(picks).flat(), [picks]),
    optionGroups,
    toggleRemoved,
    togglePick,
    unitPrice: recipe ? recipeUnitPrice(productPrice, recipe, picks) : productPrice,
  };
}
