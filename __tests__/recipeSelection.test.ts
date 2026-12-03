import {
  recipeUnitPrice,
  toggleExtra,
  toggleIngredient,
  toOptionGroup,
} from '../src/features/merchants/hooks/useRecipeSelection';
import type { Recipe, RecipeExtraGroup } from '../src/types';

const option = (id: string, price: number, isAvailable = true) => ({
  id, productId: `p${id}`, name: `Extra ${id}`, extraPrice: price, price, imageUrl: '', isAvailable,
});
const group = (id: string, max: number): RecipeExtraGroup => ({
  id, name: `Group ${id}`, max, options: [option(`${id}1`, 100), option(`${id}2`, 200), option(`${id}3`, 300), option(`${id}x`, 50, false)],
});
const RECIPE: Recipe = {
  ingredients: [
    { id: 'bun', name: 'Bun', isRequired: true, inStock: true },
    { id: 'tom', name: 'Tomato', isRequired: false, inStock: true },
  ],
  extraGroups: [group('a', 1), group('b', 2)],
  isUnavailable: false,
};
const [single, double] = RECIPE.extraGroups;

describe('toggleIngredient', () => {
  it('removes and restores an optional ingredient', () => {
    expect(toggleIngredient([], RECIPE.ingredients[1])).toEqual(['tom']);
    expect(toggleIngredient(['tom'], RECIPE.ingredients[1])).toEqual([]);
  });

  it('ignores a required ingredient', () => {
    expect(toggleIngredient([], RECIPE.ingredients[0])).toEqual([]);
  });
});

describe('toggleExtra', () => {
  it('replaces the pick in a group of 1, and a second tap clears it', () => {
    let picked = toggleExtra({}, single, single.options[0]);
    picked = toggleExtra(picked, single, single.options[1]);
    expect(picked).toEqual({ a: ['a2'] });
    expect(toggleExtra(picked, single, single.options[1])).toEqual({ a: [] });
  });

  it('stops at the group limit', () => {
    let picked = toggleExtra({}, double, double.options[0]);
    picked = toggleExtra(picked, double, double.options[1]);
    picked = toggleExtra(picked, double, double.options[2]);
    expect(picked).toEqual({ b: ['b1', 'b2'] });
  });

  it('ignores an out-of-stock option', () => {
    expect(toggleExtra({}, double, double.options[3])).toEqual({});
  });
});

describe('recipeUnitPrice', () => {
  it('is the product price plus the chosen extras', () => {
    expect(recipeUnitPrice(900, RECIPE, { a: ['a2'], b: ['b1', 'b3'] })).toBe(900 + 200 + 100 + 300);
    expect(recipeUnitPrice(900, RECIPE, {})).toBe(900);
  });
});

describe('toOptionGroup', () => {
  it('shows an extra group as an optional option group priced at what the customer pays', () => {
    expect(toOptionGroup(single)).toMatchObject({
      id: 'a', name: 'Group a', minSelections: 0, maxSelections: 1,
      options: [{ id: 'a1', name: 'Extra a1', priceDelta: 100, isAvailable: true }, {}, {}, { isAvailable: false }],
    });
  });
});
