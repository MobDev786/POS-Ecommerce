import { mapDishCategories } from '../src/services/remote/mappers/dishCategories';
import { dishRows } from '../src/features/home/dishRows';

const PIZZA_PHOTO = 'https://data.dakarpos.com/resources/auto_457/products/pizza_thumbnail.jpg';

describe('mapDishCategories (Storefront/GetDishCategories)', () => {
  it('maps each entry to a name, its place and item counts and its photo', () => {
    expect(
      mapDishCategories([{ name: 'PIZZA', storeCount: 1, productCount: 8, photo: PIZZA_PHOTO }]),
    ).toEqual([{ name: 'PIZZA', storeCount: 1, productCount: 8, imageUrl: PIZZA_PHOTO }]);
  });

  it('trims names and drops entries without one', () => {
    const mapped = mapDishCategories([{ name: '  WRAPS PITAS ' }, { name: '   ' }, {}]);
    expect(mapped.map(dish => dish.name)).toEqual(['WRAPS PITAS']);
  });

  it('reads missing counts as zero and a missing photo as none', () => {
    expect(mapDishCategories([{ name: 'Sweets' }])).toEqual([
      { name: 'Sweets', storeCount: 0, productCount: 0, imageUrl: '' },
    ]);
  });

  it('lists a dish once even when the API repeats it in another case', () => {
    const mapped = mapDishCategories([{ name: 'Desserts' }, { name: 'DESSERTS' }]);
    expect(mapped.map(dish => dish.name)).toEqual(['Desserts']);
  });

  it('shows at most twelve, as the web does', () => {
    const many = Array.from({ length: 20 }, (_, index) => ({ name: `Dish ${index}` }));
    expect(mapDishCategories(many)).toHaveLength(12);
  });

  it('reads a non-list answer as no categories', () => {
    expect(mapDishCategories(null)).toEqual([]);
    expect(mapDishCategories({ name: 'PIZZA' })).toEqual([]);
  });

  it('reads field names in any case', () => {
    expect(mapDishCategories([{ Name: 'Seafood', StoreCount: 4, ProductCount: 37, Photo: PIZZA_PHOTO }])).toEqual([
      { name: 'Seafood', storeCount: 4, productCount: 37, imageUrl: PIZZA_PHOTO },
    ]);
  });
});

describe('dishRows (the home rows)', () => {
  const dishes = (n: number) => Array.from({ length: n }, (_, index) => ({ name: `Dish ${index}`, storeCount: 1, productCount: 1, imageUrl: '' }));

  it('shows nothing for fewer than three', () => {
    expect(dishRows(dishes(2))).toEqual({ first: [], more: [] });
    expect(dishRows([])).toEqual({ first: [], more: [] });
  });

  it('puts up to six in the first row and nothing in the second', () => {
    expect(dishRows(dishes(3))).toMatchObject({ first: dishes(3), more: [] });
    expect(dishRows(dishes(6)).first).toHaveLength(6);
    expect(dishRows(dishes(6)).more).toEqual([]);
  });

  it('puts the seventh to twelfth in "More categories"', () => {
    const rows = dishRows(dishes(12));
    expect(rows.first.map(dish => dish.name)).toEqual(dishes(6).map(dish => dish.name));
    expect(rows.more.map(dish => dish.name)).toEqual(dishes(12).slice(6).map(dish => dish.name));
  });
});
