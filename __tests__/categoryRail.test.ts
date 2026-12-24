import { categoryFallbackFor, categoryPhotoFor } from '../src/features/home/categoryArt';
import { parseCategoryLink } from '../src/features/home/categoryLink';
import {
  businessTypeSlug,
  categoryBusinessTypes,
  findCategoryByLink,
  mapBusinessTypesToCategories,
  readBusinessTypes,
} from '../src/services/remote/mappers/stores';
import { env } from '../src/config/env';

const LIVE_TYPES = [
  { id: 1, label: 'Adult' },
  { id: 4, label: 'Café & Food Truck' },
  { id: 10, label: 'Footwear' },
  { id: 20, label: 'Restaurant' },
  { id: 26, label: 'Tools & Hardware' },
  { id: 28, label: 'Kids & Baby' },
];

describe('reading Storefront/GetBusinessTypes', () => {
  it('takes the envelope or a bare array', () => {
    expect(readBusinessTypes({ success: true, data: LIVE_TYPES })).toEqual(LIVE_TYPES);
    expect(readBusinessTypes(LIVE_TYPES)).toEqual(LIVE_TYPES);
  });

  it('treats success false or a list that is not one as an error', () => {
    expect(readBusinessTypes({ success: false, data: LIVE_TYPES })).toBeNull();
    expect(readBusinessTypes({ success: true, data: { id: 1 } })).toBeNull();
    expect(readBusinessTypes(null)).toBeNull();
  });

  it('keeps the order the API sends', () => {
    expect(mapBusinessTypesToCategories(LIVE_TYPES).map(type => type.id)).toEqual(['1', '4', '10', '20', '26', '28']);
  });
});

describe('the tile a business type draws', () => {
  it('uses the bundled photo for a mapped id', () => {
    for (const id of [2, 4, 5, 7, 9, 11, 12, 13, 14, 15, 16, 19, 20, 23, 28]) {
      expect(categoryPhotoFor(id)).toBeDefined();
    }
  });

  it('gives Adult, Fashion and Liquor their icon tiles, as on the web', () => {
    expect(categoryPhotoFor(1)).toBeUndefined();
    expect(categoryPhotoFor(8)).toBeUndefined();
    expect(categoryPhotoFor(18)).toBeUndefined();
    expect(categoryFallbackFor('Liquor Stores & Bottle Shop')).toMatchObject({ icon: 'Wine' });
    expect(categoryFallbackFor('Adult')).toMatchObject({ icon: 'Heart' });
    expect(categoryFallbackFor('Fashion & Clothing')).toMatchObject({ icon: 'Shirt' });
  });

  it('gives Footwear and Tools no photo, so their fallback shows', () => {
    expect(categoryPhotoFor(10)).toBeUndefined();
    expect(categoryPhotoFor(26)).toBeUndefined();
    expect(categoryFallbackFor('Footwear')).toMatchObject({ icon: 'Footprints', from: '#fdba74', to: '#ea580c' });
    expect(categoryFallbackFor('Footwear').render).toBeDefined();
    expect(categoryFallbackFor('Tools & Hardware')).toMatchObject({ icon: 'Hammer', from: '#cbd5e1', to: '#475569' });
    expect(categoryFallbackFor('Tools & Hardware').render).toBeDefined();
  });

  it('takes the first rule that matches, in order', () => {
    expect(categoryFallbackFor('Hair & Beauty Salon').icon).toBe('Scissors');
    expect(categoryFallbackFor('Beauty & Cosmetics').icon).toBe('Sparkles');
    expect(categoryFallbackFor('Sports Team').icon).toBe('Trophy');
    expect(categoryFallbackFor('Sporting & Outdoor').icon).toBe('Tent');
    expect(categoryFallbackFor('Other Non-retail').icon).toBe('Briefcase');
    expect(categoryFallbackFor('Other Retail').icon).toBe('ShoppingBag');
    expect(categoryFallbackFor('Café & Food Truck').icon).toBe('Coffee');
  });

  it('draws the icon alone where the rule has no 3D picture, and the store icon for no match', () => {
    expect(categoryFallbackFor('Adult').render).toBeUndefined();
    expect(categoryFallbackFor('Something new')).toEqual({ icon: 'Store', from: '#fdba74', to: '#dc841f' });
  });
});

describe('opening a category', () => {
  it('lists Restaurant and Café together, any other type alone', () => {
    expect(categoryBusinessTypes(20)).toEqual([4, 20]);
    expect(categoryBusinessTypes(4)).toEqual([4, 20]);
    expect(categoryBusinessTypes(10)).toEqual([10]);
  });

  it('builds the web slug', () => {
    expect(businessTypeSlug('Kids & Baby')).toBe('kids-baby');
    expect(businessTypeSlug('Café & Food Truck')).toBe('cafe-food-truck');
  });

  it('resolves a link by slug or id, and nothing otherwise', () => {
    const categories = mapBusinessTypesToCategories(LIVE_TYPES);
    expect(findCategoryByLink(categories, 'kids-baby')?.id).toBe('28');
    expect(findCategoryByLink(categories, '26')?.name).toBe('Tools & Hardware');
    expect(findCategoryByLink(categories, 'no-such-thing')).toBeUndefined();
    expect(findCategoryByLink(categories, '999')).toBeUndefined();
  });

  it('reads /category/<part> links on the storefront host only', () => {
    const host = env.dineIn.linkHost;
    expect(parseCategoryLink(`https://${host}/category/kids-baby`)).toBe('kids-baby');
    expect(parseCategoryLink(`https://${host}/category/20?x=1`)).toBe('20');
    expect(parseCategoryLink(`https://${host}/mt?q=abc`)).toBeUndefined();
    expect(parseCategoryLink('https://example.com/category/kids-baby')).toBeUndefined();
  });
});
