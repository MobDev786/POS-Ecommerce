import { mapRecipe } from '../src/services/remote/mappers/recipe';
import type { RecipeDto } from '../src/services/remote/dto';

const menuPrices: Record<string, number> = { '4': 120, '2': 250 };
const menuPriceOf = (id: string) => menuPrices[id];

const ingredient = (id: string, name: string, isRequired: boolean, currentInventory = 10) => ({
  recipeIngredientID: `${id}&&_aaaa`,
  productID: `${id}0&&_bbbb`,
  productName: name,
  quantity: '1.000',
  unit: 'Each',
  isRequired,
  currentInventory,
  imageURL: '',
});

const RECIPE: RecipeDto = {
  recipeID: '13&&_x',
  productID: '31&&_y',
  recipeName: 'Cheese Burger',
  instructions: '',
  isRemove: false,
  imageURL: '',
  ingredients: [ingredient('92', ' Bun ', true), ingredient('93', 'Onions', false, 0)],
  extraGroups: [
    {
      recipeExtraGroupID: '62&&_g2',
      groupName: 'Sauces',
      maxSelect: 0,
      displayOrder: 2,
      items: [],
    },
    {
      recipeExtraGroupID: '61&&_g1',
      groupName: 'Extras',
      maxSelect: 1,
      displayOrder: 1,
      items: [
        {
          recipeExtraItemID: '150&&_i2',
          productID: '2&&_p2',
          productName: 'Fries',
          quantity: '1.000',
          unit: 'Kilogram',
          extraPrice: '1.50',
          displayOrder: 2,
          currentInventory: 0,
          imageURL: 'fries.png',
        },
        {
          recipeExtraItemID: '149&&_i1',
          productID: '4&&_p1',
          productName: ' Coke ',
          quantity: '1.000',
          unit: 'Each',
          extraPrice: '0.00',
          displayOrder: 1,
          currentInventory: 188,
          imageURL: 'coke.png',
        },
      ],
    },
  ],
  relatedProducts: [],
};

describe('mapRecipe', () => {
  it('is null for a plain product, or a recipe with nothing to show', () => {
    expect(mapRecipe(null, menuPriceOf)).toBeNull();
    expect(mapRecipe({ ...RECIPE, ingredients: [], extraGroups: [] }, menuPriceOf)).toBeNull();
  });

  const recipe = mapRecipe(RECIPE, menuPriceOf)!;

  it('lists ingredients with trimmed names, keeping their ids as received', () => {
    expect(recipe.ingredients).toEqual([
      { id: '92&&_aaaa', name: 'Bun', isRequired: true, inStock: true },
      { id: '93&&_aaaa', name: 'Onions', isRequired: false, inStock: false },
    ]);
  });

  it('orders groups and options by displayOrder; no limit means unlimited', () => {
    expect(recipe.extraGroups.map(g => g.name)).toEqual(['Extras', 'Sauces']);
    expect(recipe.extraGroups[0].max).toBe(1);
    expect(recipe.extraGroups[1].max).toBe(Infinity);
    expect(recipe.extraGroups[0].options.map(o => o.name)).toEqual(['Coke', 'Fries']);
  });

  it('prices an extra at its extra price, or at its menu price when that is 0.00', () => {
    const [coke, fries] = recipe.extraGroups[0].options;
    expect(fries).toMatchObject({ extraPrice: 150, price: 150 });
    expect(coke).toMatchObject({ extraPrice: 0, price: 120 });
  });

  it('marks an out-of-stock extra unavailable and keeps its ids as received', () => {
    const [coke, fries] = recipe.extraGroups[0].options;
    expect(fries).toMatchObject({ id: '150&&_i2', productId: '2&&_p2', isAvailable: false });
    expect(coke).toMatchObject({ id: '149&&_i1', productId: '4&&_p1', isAvailable: true, imageUrl: 'coke.png' });
  });

  it('is unavailable only when a required ingredient is out of stock', () => {
    expect(recipe.isUnavailable).toBe(false);
    const noBun = mapRecipe(
      { ...RECIPE, ingredients: [ingredient('92', 'Bun', true, 0)] },
      menuPriceOf,
    )!;
    expect(noBun.isUnavailable).toBe(true);
  });
});
