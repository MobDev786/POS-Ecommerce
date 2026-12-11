import { removalGroup } from '../src/features/merchants/recipeRemoval';
import type { RecipeIngredient } from '../src/types';

const ingredient = (id: string, name: string, isRequired = false): RecipeIngredient => ({
  id,
  name,
  isRequired,
  inStock: true,
});

const BUN = ingredient('1', 'Bun', true);
const KETCHUP = ingredient('2', 'Ketchup');
const MAYO = ingredient('3', 'Mayo Sauce');

describe('removalGroup', () => {
  it('offers only the ingredients a customer may leave out', () => {
    const group = removalGroup([BUN, KETCHUP, MAYO], 'Remove from Burger');
    expect(group?.name).toBe('Remove from Burger');
    expect(group?.options.map(option => option.name)).toEqual(['Ketchup', 'Mayo Sauce']);
    expect(group?.options.map(option => String(option.id))).toEqual(['2', '3']);
  });

  it('is optional, free, and lets every removable ingredient be ticked', () => {
    const group = removalGroup([BUN, KETCHUP, MAYO], 'Remove from Burger');
    expect(group?.minSelections).toBe(0);
    expect(group?.maxSelections).toBe(2);
    expect(group?.options.every(option => option.priceDelta === 0 && option.isAvailable)).toBe(true);
  });

  it('has nothing to offer when every ingredient is required', () => {
    expect(removalGroup([BUN], 'Remove from Burger')).toBeNull();
  });
});
