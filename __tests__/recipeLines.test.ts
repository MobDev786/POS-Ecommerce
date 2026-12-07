import {
  basketReducer,
  lineAdded,
  lineQuantityChanged,
  recipeLineAdded,
  selectBasketQuantities,
  type BasketLine,
  type BasketState,
} from '../src/features/basket/basketSlice';
import {
  buildRecipeAdd,
  lineKey,
  recipeCorrelationId,
  recipeLineKey,
  recipeSummary,
} from '../src/features/basket/recipeLines';
import type { MerchantId, Product, ProductId, Recipe } from '../src/types';

const MERCHANT = '4.351.1' as MerchantId;
const SITE = 'D5FaTazsmwM^';
const burger = {
  id: `${MERCHANT}|31` as ProductId,
  merchantId: MERCHANT,
  name: 'Cheese Burger',
  imageUrl: 'burger.png',
  price: 900,
} as Product;

const RECIPE: Recipe = {
  ingredients: [
    { id: '70&&_a', name: 'Bun', isRequired: true, inStock: true },
    { id: '72&&_b', name: 'Tomato', isRequired: false, inStock: true },
    { id: '71&&_c', name: 'Onions', isRequired: false, inStock: true },
  ],
  extraGroups: [
    {
      id: '61&&_g',
      name: 'Extras',
      max: 2,
      options: [
        { id: '150&&_i', productId: '2&&_p', name: 'Fries', extraPrice: 150, price: 150, imageUrl: 'f.png', isAvailable: true },
        { id: '149&&_i', productId: '4&&_p', name: 'Coke', extraPrice: 0, price: 120, imageUrl: 'c.png', isAvailable: true },
      ],
    },
  ],
  isUnavailable: false,
};

const add = (removedIds: string[], extraIds: string[], quantity = 1) =>
  buildRecipeAdd({ product: burger, merchantId: MERCHANT, siteHash: SITE, outletId: 1, recipe: RECIPE, removedIds, extraIds, quantity });

const dispatchAdd = (state: BasketState | undefined, removedIds: string[], extraIds: string[], quantity = 1) =>
  basketReducer(
    state,
    recipeLineAdded({ merchantId: MERCHANT, merchantName: 'mc', merchantImageUrl: '', ...add(removedIds, extraIds, quantity) }),
  );

const recipeLines = (state: BasketState) => state.lines.filter(l => l.recipe);
const extraLines = (state: BasketState) => state.lines.filter(l => l.recipeExtra);

describe('recipeCorrelationId', () => {
  it('hashes a key exactly as the web storefront does', () => {
    expect(recipeCorrelationId('31@D5FaTazsmwM^:1')).toBe(18348271);
    expect(recipeCorrelationId('31@D5FaTazsmwM^:1::72|71')).toBe(52764973);
    expect(recipeCorrelationId('35@D5FaTazsmwM^:1::95')).toBe(45268418);
  });
});

describe('recipeLineKey', () => {
  it('is product@site:outlet, with the sorted bare removed ids when any', () => {
    expect(recipeLineKey(burger.id, SITE, '1&&_x', [])).toBe('31@D5FaTazsmwM^:1');
    expect(recipeLineKey(burger.id, SITE, 1, ['72&&_b', '71&&_c'])).toBe('31@D5FaTazsmwM^:1::71|72');
  });
});

describe('recipeSummary', () => {
  it('lists extras first, then removals in lower case', () => {
    expect(recipeSummary([{ name: 'Fries' }], [{ name: 'Tomato' }])).toBe('+ Fries, No tomato');
    expect(recipeSummary([], [])).toBe('');
  });
});

describe('buildRecipeAdd', () => {
  it('prices the recipe line at the product price and each extra at its own price', () => {
    const { line, extraLines: extras } = add(['72&&_b'], ['150&&_i', '149&&_i'], 2);
    expect(line).toMatchObject({ productId: burger.id, unitPrice: 900, quantity: 2, optionsSummary: '+ Fries, + Coke, No tomato' });
    expect(line.recipe).toMatchObject({
      key: '31@D5FaTazsmwM^:1::72',
      correlationId: recipeCorrelationId('31@D5FaTazsmwM^:1::72'),
      removedIngredientIds: ['72&&_b'],
      extras: [
        { productId: '2&&_p', name: 'Fries', recipeExtraItemId: '150&&_i', quantity: 2, extraPrice: 150, price: 150 },
        { productId: '4&&_p', name: 'Coke', recipeExtraItemId: '149&&_i', quantity: 2, extraPrice: 0, price: 120 },
      ],
    });
    expect(extras.map(e => [e.productId, e.name, e.unitPrice, e.quantity])).toEqual([
      [`${MERCHANT}|2`, 'Fries', 150, 2],
      [`${MERCHANT}|4`, 'Coke', 120, 2],
    ]);
    expect(extras[0].recipeExtra).toEqual({
      parentKey: '31@D5FaTazsmwM^:1::72',
      correlationId: line.recipe!.correlationId,
      recipeExtraItemId: '150&&_i',
    });
  });

  it('gives a recipe line with no choices no correlation id', () => {
    const { line, extraLines: extras } = add([], []);
    expect(line.recipe).toMatchObject({ key: '31@D5FaTazsmwM^:1', correlationId: null, extras: [] });
    expect(line.optionsSummary).toBeUndefined();
    expect(extras).toEqual([]);
  });

  it('ignores a required ingredient and an unavailable or unknown extra', () => {
    const recipe = {
      ...RECIPE,
      extraGroups: [{ ...RECIPE.extraGroups[0], options: [{ ...RECIPE.extraGroups[0].options[0], isAvailable: false }] }],
    };
    const { line, extraLines: extras } = buildRecipeAdd({
      product: burger, merchantId: MERCHANT, siteHash: SITE, outletId: 1, recipe,
      removedIds: ['70&&_a'], extraIds: ['150&&_i', 'nope'], quantity: 1,
    });
    expect(line.recipe).toMatchObject({ key: '31@D5FaTazsmwM^:1', removedIngredientIds: [], extras: [] });
    expect(extras).toEqual([]);
  });
});

describe('lineKey', () => {
  it('tells recipe, extra and plain lines apart', () => {
    const { line, extraLines: extras } = add(['72&&_b'], ['150&&_i']);
    expect(lineKey(line)).toBe('r:31@D5FaTazsmwM^:1::72');
    expect(lineKey(extras[0])).toBe('x:31@D5FaTazsmwM^:1::72:2');
    const plain: BasketLine = { productId: burger.id, name: 'x', imageUrl: '', unitPrice: 1, quantity: 1 };
    expect(lineKey(plain)).toBe(`p:${burger.id}|`);
    expect(lineKey({ ...plain, optionsSummary: 'Large' })).toBe(`p:${burger.id}|Large`);
  });
});

describe('recipe lines in the basket', () => {
  it('merges the same removals into one line and accumulates its extras (web behaviour)', () => {
    let state = dispatchAdd(undefined, ['72&&_b'], ['150&&_i']);
    state = dispatchAdd(state, ['72&&_b'], ['149&&_i', '150&&_i']);

    expect(recipeLines(state)).toHaveLength(1);
    const [line] = recipeLines(state);
    expect(line.quantity).toBe(2);
    expect(line.recipe!.extras.map(e => [e.name, e.quantity])).toEqual([['Fries', 2], ['Coke', 1]]);
    expect(line.optionsSummary).toBe('+ Fries, + Coke, No tomato');
    expect(extraLines(state).map(e => [e.name, e.quantity])).toEqual([['Fries', 2], ['Coke', 1]]);
  });

  it('keeps different removals on separate lines with independent quantities', () => {
    let state = dispatchAdd(undefined, ['72&&_b'], []);
    state = dispatchAdd(state, ['71&&_c'], []);
    expect(recipeLines(state)).toHaveLength(2);

    const [tomatoLess, onionLess] = recipeLines(state);
    state = basketReducer(state, lineQuantityChanged({ productId: burger.id, key: lineKey(onionLess), quantity: 3 }));
    expect(recipeLines(state).map(l => l.quantity)).toEqual([1, 3]);
    expect(lineKey(recipeLines(state)[0])).toBe(lineKey(tomatoLess));
  });

  it('removes a recipe line’s extras with it, and only its own', () => {
    let state = dispatchAdd(undefined, ['72&&_b'], ['150&&_i']);
    state = dispatchAdd(state, ['71&&_c'], ['150&&_i']);
    const [first] = recipeLines(state);

    state = basketReducer(state, lineQuantityChanged({ productId: burger.id, key: lineKey(first), quantity: 0 }));

    expect(recipeLines(state).map(l => l.recipe!.key)).toEqual(['31@D5FaTazsmwM^:1::71']);
    expect(extraLines(state).map(l => l.recipeExtra!.parentKey)).toEqual(['31@D5FaTazsmwM^:1::71']);
  });

  it('leaves extras alone when the recipe line’s quantity changes (web behaviour)', () => {
    let state = dispatchAdd(undefined, [], ['150&&_i']);
    const [line] = recipeLines(state);
    state = basketReducer(state, lineQuantityChanged({ productId: burger.id, key: lineKey(line), quantity: 4 }));
    expect(extraLines(state)[0].quantity).toBe(1);
  });

  it('keeps another store’s lines when a recipe is added (a basket holds several stores)', () => {
    let state = basketReducer(
      undefined,
      lineAdded({
        merchantId: 'x.1.1' as MerchantId, merchantName: 'x', merchantImageUrl: '',
        line: { productId: 'x.1.1|9' as ProductId, name: 'Other', imageUrl: '', unitPrice: 1, quantity: 1 },
      }),
    );
    state = dispatchAdd(state, [], []);
    expect(state.merchantId).toBe('x.1.1');
    expect(state.lines.map(l => l.name)).toEqual(['Other', 'Cheese Burger']);
  });

  it('keeps a basket saved before recipes working by product id', () => {
    const saved: BasketLine = { productId: burger.id, name: 'Old', imageUrl: '', unitPrice: 500, quantity: 1 };
    let state = basketReducer(
      undefined,
      lineAdded({ merchantId: MERCHANT, merchantName: 'mc', merchantImageUrl: '', line: saved }),
    );
    state = basketReducer(state, lineQuantityChanged({ productId: burger.id, quantity: 2 }));
    expect(state.lines[0].quantity).toBe(2);
    state = basketReducer(state, lineQuantityChanged({ productId: burger.id, key: lineKey(saved), quantity: 0 }));
    expect(state.lines).toEqual([]);
  });

  it('does not count extras on the menu’s quantity badges', () => {
    const state = dispatchAdd(undefined, [], ['150&&_i']);
    expect(selectBasketQuantities({ basket: state })).toEqual({ [burger.id]: 1 });
  });
});
