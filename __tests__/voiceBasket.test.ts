import { buildVoiceBasket } from '../src/features/voiceOrder/voiceBasket';
import type { VoiceItem } from '../src/features/voiceOrder/voiceOrderTypes';
import type { MerchantId, Product, ProductId, Recipe } from '../src/types';

const MERCHANT = '4.351.1' as MerchantId;
const SITE = 'D5FaTazsmwM^';

const product = (n: number, name: string, price: number): Product =>
  ({
    id: `${MERCHANT}|${n}` as ProductId,
    merchantId: MERCHANT,
    name,
    imageUrl: `${n}.png`,
    price,
    stock: 7,
    categoryId: 'c1',
  }) as Product;

const fries = product(31, 'Large Fries', 350);
const kebab = product(32, 'Kebab Wrap', 800);
const lemonade = product(33, 'Mint Lemonade', 300);

const KEBAB_RECIPE: Recipe = {
  ingredients: [
    { id: 'i1', name: 'Onions', isRequired: false, inStock: true },
    { id: 'i2', name: 'Bread', isRequired: true, inStock: true },
  ],
  extraGroups: [],
  isUnavailable: false,
};

const voice = (p: Product, quantity: number, removals?: string[], note?: string): VoiceItem => ({
  key: [p.id, ...(removals ?? [])].join('|'),
  productId: p.id,
  name: p.name,
  unitPrice: p.price,
  quantity,
  ...(removals ? { removals, note } : {}),
});

function build(items: VoiceItem[], recipes: [ProductId, Recipe | null][] = []) {
  return buildVoiceBasket({
    items,
    products: [fries, kebab, lemonade],
    recipes: new Map(recipes),
    merchantId: MERCHANT,
    siteHash: SITE,
    outletId: 1,
  });
}

describe('buildVoiceBasket', () => {
  it('makes a plain line at the menu price, with the spoken note for the kitchen', () => {
    const { lines, unavailable } = build([voice(fries, 2, ['salt'], 'No salt')]);
    expect(unavailable).toEqual([]);
    expect(lines).toEqual([
      {
        productId: fries.id,
        name: 'Large Fries',
        imageUrl: '31.png',
        unitPrice: 350,
        quantity: 2,
        optionsSummary: 'No salt',
        stock: 7,
        categoryId: 'c1',
      },
    ]);
  });

  it('takes a spoken removal out of the recipe when it names an optional ingredient', () => {
    const { lines } = build([voice(kebab, 1, ['onion'], 'No onion')], [[kebab.id, KEBAB_RECIPE]]);
    expect(lines).toHaveLength(1);
    expect(lines[0].recipe?.removedIngredientIds).toEqual(['i1']);
    // The recipe's own summary, not the spoken note on top of it.
    expect(lines[0].optionsSummary).toBe('No onions');
  });

  it('never removes a required ingredient; the note goes to the kitchen instead', () => {
    const { lines } = build([voice(kebab, 1, ['bread'], 'Without bread')], [[kebab.id, KEBAB_RECIPE]]);
    expect(lines[0].recipe?.removedIngredientIds).toEqual([]);
    expect(lines[0].optionsSummary).toBe('Without bread');
  });

  it('sends the kitchen only what names something in the recipe ("without price" is not)', () => {
    const { lines } = build([voice(kebab, 1, ['price'], 'Without price')], [[kebab.id, KEBAB_RECIPE]]);
    expect(lines[0].optionsSummary).toBeUndefined();
  });

  it('keeps the part of a note that names the recipe and drops the rest', () => {
    const { lines } = build(
      [voice(kebab, 1, ['bread', 'price'], 'Without bread, Without price')],
      [[kebab.id, KEBAB_RECIPE]],
    );
    expect(lines[0].optionsSummary).toBe('Without bread');
  });

  it('does not repeat a removal the recipe already made', () => {
    const { lines } = build([voice(kebab, 1, ['bread', 'onion'], 'No onion, Without bread')], [[kebab.id, KEBAB_RECIPE]]);
    expect(lines[0].optionsSummary).toBe('No onions, Without bread');
  });

  it('keeps every note when the recipe lists no ingredients to check against', () => {
    const { lines } = build([voice(kebab, 1, ['ice'], 'No ice')], [[kebab.id, { ...KEBAB_RECIPE, ingredients: [] }]]);
    expect(lines[0].optionsSummary).toBe('No ice');
  });

  it('leaves out an item whose recipe cannot be made, and says which', () => {
    const { lines, unavailable } = build(
      [voice(kebab, 1), voice(lemonade, 2)],
      [[kebab.id, { ...KEBAB_RECIPE, isUnavailable: true }]],
    );
    expect(unavailable).toEqual(['Kebab Wrap']);
    expect(lines.map(line => line.name)).toEqual(['Mint Lemonade']);
  });

  it('leaves out an item that is no longer on the menu', () => {
    const gone = { ...voice(lemonade, 1), productId: `${MERCHANT}|99` as ProductId, name: 'Old Drink' };
    expect(build([gone]).unavailable).toEqual(['Old Drink']);
  });

  it('skips items set to zero', () => {
    expect(build([voice(fries, 0)]).lines).toEqual([]);
  });
});
