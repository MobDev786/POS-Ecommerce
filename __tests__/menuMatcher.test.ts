import { createMenuParser, matchOrder, soundsLike, suggestItems } from '../src/features/voiceOrder/menuMatcher';
import type { MerchantId, Product, ProductId } from '../src/types';

const product = (id: string, name: string, price: number): Product => ({
  id: id as ProductId,
  merchantId: 'm1' as MerchantId,
  name,
  description: '',
  imageUrl: `https://img/${id}.png`,
  price,
  isPopular: false,
});

const burger = product('p1', 'Chicken Burger', 950);
const crispy = product('p2', 'Crispy Chicken Burger', 1100);
const fries = product('p3', 'Large Fries', 350);
const lemonade = product('p4', 'Mint Lemonade', 300);
const sprite = product('p5', 'Sprite, 330ml', 165);
const spriteZero = product('p6', 'Sprite Zero, 330ml', 165);
const cola = product('p7', 'Coca Cola, 330ml', 165);
const wrap = product('p8', 'Kebab Wrap', 800);
const menu = [burger, crispy, fries, lemonade, sprite, spriteZero, cola, wrap];

const brief = (text: string) =>
  matchOrder(text, menu).map(item => [item.name, item.quantity, item.note ?? null] as const);

describe('matchOrder', () => {
  it('reads the sample order against the menu', () => {
    const items = matchOrder('Two chicken burgers, one large fries with no salt, and two mint lemonades', menu);
    expect(items).toEqual([
      { key: 'p1', productId: 'p1', name: 'Chicken Burger', unitPrice: 950, quantity: 2 },
      {
        key: 'p3|salt',
        productId: 'p3',
        name: 'Large Fries',
        unitPrice: 350,
        quantity: 1,
        note: 'No salt',
        removals: ['salt'],
      },
      { key: 'p4', productId: 'p4', name: 'Mint Lemonade', unitPrice: 300, quantity: 2 },
    ]);
  });

  it('reads digits and "a"', () => {
    expect(brief('2 sprite zero and a coca cola please')).toEqual([
      ['Sprite Zero, 330ml', 2, null],
      ['Coca Cola, 330ml', 1, null],
    ]);
  });

  it('prefers the exact name over a longer one that starts the same', () => {
    expect(brief('one sprite')).toEqual([['Sprite, 330ml', 1, null]]);
  });

  it('prefers the name that covers what was said best', () => {
    expect(brief('a crispy chicken burger')).toEqual([['Crispy Chicken Burger', 1, null]]);
  });

  it('reads Maltese numbers, "u" and "mingħajr"', () => {
    expect(brief('żewġ chicken burgers u wieħed large fries mingħajr melħ')).toEqual([
      ['Chicken Burger', 2, null],
      ['Large Fries', 1, 'Mingħajr melħ'],
    ]);
  });

  it('forgives a small spelling difference', () => {
    expect(brief('three kebap wraps')).toEqual([['Kebab Wrap', 3, null]]);
  });

  it('adds up the same item said twice', () => {
    expect(brief('a mint lemonade and two more mint lemonades')).toEqual([['Mint Lemonade', 3, null]]);
  });

  it('keeps the same item with different notes apart', () => {
    expect(brief('one large fries and one large fries without salt')).toEqual([
      ['Large Fries', 1, null],
      ['Large Fries', 1, 'Without salt'],
    ]);
  });

  it('ignores a word that could be several items', () => {
    expect(brief('two chicken')).toEqual([]);
  });

  it('returns nothing when nothing on the menu was said', () => {
    expect(brief('hello there, how are you')).toEqual([]);
  });

  it('caps the quantity at 20', () => {
    expect(brief('50 mint lemonades')).toEqual([['Mint Lemonade', 20, null]]);
  });

  describe('one word of a longer name', () => {
    const salad = product('s1', 'Large Salad', 945);
    const meal = product('s2', 'Chicken Burger Fries', 645);
    const kebab = product('s3', 'Kebab Wrap', 800);
    const venue = [salad, meal, kebab];
    const said = (text: string) => matchOrder(text, venue).map(item => [item.name, item.quantity] as const);

    it('is not taken when the next word belongs to another item', () => {
      expect(said('one large fries with no salt')).toEqual([]);
    });

    it('still finds the item when said in full', () => {
      expect(said('a large salad')).toEqual([['Large Salad', 1]]);
    });

    it('is taken when nothing after it points elsewhere', () => {
      expect(said('two kebab please')).toEqual([['Kebab Wrap', 2]]);
    });
  });

  it('createMenuParser parses with its menu', () => {
    expect(createMenuParser(menu).parse('a kebab wrap')).toEqual([
      { key: 'p8', productId: 'p8', name: 'Kebab Wrap', unitPrice: 800, quantity: 1 },
    ]);
  });
});

// A menu like the real one: the meals are named "<meat> Burger Fries".
const chickenMeal = product('c1', 'Chicken Burger Fries', 645);
const lambMeal = product('c2', 'Lamb Burger Fries', 695);
const cheeseBurger = product('c3', 'Cheese Burger', 700);
const plainFries = product('c4', 'Fries', 250);
const meals = [chickenMeal, lambMeal, cheeseBurger, plainFries, cola];
const meal = (text: string) =>
  matchOrder(text, meals).map(item => [item.name, item.quantity, item.note ?? null] as const);

describe('soundsLike', () => {
  it('hears words that sound the same', () => {
    expect(soundsLike('price', 'fries')).toBe(true);
    expect(soundsLike('prize', 'fries')).toBe(true);
  });

  it('keeps words apart that do not', () => {
    expect(soundsLike('salt', 'fries')).toBe(false);
    expect(soundsLike('onion', 'fries')).toBe(false);
  });

  it('does not guess on short words', () => {
    expect(soundsLike('fry', 'pry')).toBe(false);
  });
});

describe('the rest of a name, said after it', () => {
  it('finishes the item with a word that sounds like the rest ("with fries" heard as "without price")', () => {
    expect(meal('chicken burger without price')).toEqual([['Chicken Burger Fries', 1, null]]);
  });

  it('after "with"', () => {
    expect(meal('chicken burger with price')).toEqual([['Chicken Burger Fries', 1, null]]);
    expect(meal('chicken burger with fries')).toEqual([['Chicken Burger Fries', 1, null]]);
  });

  it('straight after it', () => {
    expect(meal('chicken burger price')).toEqual([['Chicken Burger Fries', 1, null]]);
    expect(brief('one large price')).toEqual([['Large Fries', 1, null]]);
  });

  it('keeps a real "without" as a note', () => {
    expect(meal('chicken burger without fries')).toEqual([['Chicken Burger Fries', 1, 'Without fries']]);
  });

  it('carries on with the next item', () => {
    expect(meal('two chicken burger with fries and a coca cola')).toEqual([
      ['Chicken Burger Fries', 2, null],
      ['Coca Cola, 330ml', 1, null],
    ]);
  });
});

describe('suggestItems', () => {
  const names = (text: string) => suggestItems(text, meals).map(item => item.name);

  it('offers the items a word could mean, the one it says most of first', () => {
    expect(names('a burger')).toEqual(['Cheese Burger', 'Chicken Burger Fries', 'Lamb Burger Fries']);
  });

  it('puts the closest first', () => {
    expect(names('a lam burger')[0]).toBe('Lamb Burger Fries');
    expect(names('some prize')[0]).toBe('Fries');
  });

  it('leaves out what was already ordered', () => {
    expect(names('chicken burger fries and a burger')).toEqual(['Cheese Burger', 'Lamb Burger Fries']);
  });

  it('offers a dish once, though the menu lists it under more than one id', () => {
    // The same meal again under Lunch, with its own id.
    const lunchChicken = product('l1', 'Chicken Burger Fries', 645);
    const offered = suggestItems('a burger', [...meals, lunchChicken], 5).map(item => item.name);
    expect(offered.filter(name => name === 'Chicken Burger Fries')).toHaveLength(1);
  });

  it('leaves out what was ordered, though it is listed again under another id', () => {
    const lunchChicken = product('l1', 'Chicken Burger Fries', 645);
    const offered = suggestItems('chicken burger fries and a burger', [...meals, lunchChicken]).map(item => item.name);
    expect(offered).not.toContain('Chicken Burger Fries');
  });

  it('offers nothing for words not like anything on the menu', () => {
    expect(names('a pepsi please')).toEqual([]);
    expect(names('I would like to order')).toEqual([]);
  });

  it('offers nothing when everything was found', () => {
    expect(names('a cheese burger')).toEqual([]);
  });

  it('gives each one as an item to add, one of it', () => {
    expect(suggestItems('a lam burger', meals)[0]).toEqual({
      key: 'c2',
      productId: 'c2',
      name: 'Lamb Burger Fries',
      unitPrice: 695,
      quantity: 1,
    });
  });

  it('is offered by the menu parser too', () => {
    expect(createMenuParser(meals).suggest?.('a burger')).toHaveLength(3);
  });
});
