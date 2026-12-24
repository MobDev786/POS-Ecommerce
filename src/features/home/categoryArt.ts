import type { ImageSourcePropType } from 'react-native';

/**
 * What a business-type tile on the Home rail shows, as the web storefront
 * draws it. Pictures are bundled with the app and keyed by business type id
 * (Storefront/GetBusinessTypes); the API sends none.
 */

const PHOTO = {
  beauty: require('../../assets/images/categories/beauty.jpg'),
  restaurant: require('../../assets/images/categories/restaurant.jpg'),
  electronics: require('../../assets/images/categories/electronics.jpg'),
  flowers: require('../../assets/images/categories/flowers.jpg'),
  home: require('../../assets/images/categories/home.jpg'),
  gifts: require('../../assets/images/categories/gifts.jpg'),
  groceries: require('../../assets/images/categories/groceries.jpg'),
  health: require('../../assets/images/categories/health.jpg'),
  petSupply: require('../../assets/images/categories/pet-supply.jpg'),
  fitness: require('../../assets/images/categories/fitness.jpg'),
  kidsBaby: require('../../assets/images/categories/kids-baby.jpg'),
};

/**
 * The photograph per business type id. A type not listed here (1 Adult,
 * 8 Fashion, 10 Footwear, 18 Liquor Stores and 26 Tools & Hardware, as on
 * the web) draws its fallback tile instead.
 */
export const IMAGE_BY_TYPE_ID: Readonly<Record<number, ImageSourcePropType>> = {
  2: PHOTO.beauty,
  4: PHOTO.restaurant,
  5: PHOTO.restaurant, // a second "Café & Food Truck"
  7: PHOTO.electronics,
  9: PHOTO.flowers,
  11: PHOTO.home,
  12: PHOTO.gifts,
  13: PHOTO.groceries,
  14: PHOTO.beauty,
  15: PHOTO.health,
  16: PHOTO.home,
  19: PHOTO.petSupply,
  20: PHOTO.restaurant,
  23: PHOTO.fitness,
  28: PHOTO.kidsBaby,
};

/** The 3D pictures a fallback tile may carry (src/assets/images/categories/3d). */
const RENDER = {
  bike: require('../../assets/images/categories/3d/bike.png'),
  cbd: require('../../assets/images/categories/3d/cbd.png'),
  footwear: require('../../assets/images/categories/3d/footwear.png'),
  jewellery: require('../../assets/images/categories/3d/jewellery.png'),
  restaurant: require('../../assets/images/categories/3d/restaurant.png'),
  secondHand: require('../../assets/images/categories/3d/second-hand.png'),
  sportsTeam: require('../../assets/images/categories/3d/sports-team.png'),
  stadium: require('../../assets/images/categories/3d/stadium.png'),
  tools: require('../../assets/images/categories/3d/tools.png'),
  tourism: require('../../assets/images/categories/3d/tourism.png'),
  otherNonRetail: require('../../assets/images/categories/3d/other-non-retail.png'),
  services: require('../../assets/images/categories/3d/services.png'),
  otherRetail: require('../../assets/images/categories/3d/other-retail.png'),
};

/** Glyphs a fallback tile draws, named as lucide names them (see CategoryTile). */
export type CategoryGlyph =
  | 'Heart'
  | 'Scissors'
  | 'Sparkles'
  | 'Bike'
  | 'Coffee'
  | 'Leaf'
  | 'Headphones'
  | 'Shirt'
  | 'Flower2'
  | 'Footprints'
  | 'Armchair'
  | 'Gift'
  | 'ShoppingBasket'
  | 'Pill'
  | 'HeartPulse'
  | 'Lamp'
  | 'Gem'
  | 'Wine'
  | 'PawPrint'
  | 'UtensilsCrossed'
  | 'Recycle'
  | 'Trophy'
  | 'Ticket'
  | 'Tent'
  | 'Dumbbell'
  | 'Hammer'
  | 'Plane'
  | 'ToyBrick'
  | 'BookOpen'
  | 'Car'
  | 'Sprout'
  | 'Briefcase'
  | 'ShoppingBag'
  | 'Store';

export type CategoryFallback = {
  icon: CategoryGlyph;
  from: string;
  to: string;
  /** A 3D picture drawn on a soft wash; without one, the icon on the gradient. */
  render?: ImageSourcePropType;
};

type Rule = readonly [RegExp, CategoryGlyph, string, string, ImageSourcePropType?];

/** Matched against the label in order: the first match wins. */
const FALLBACK_RULES: readonly Rule[] = [
  [/adult/i, 'Heart', '#ff8fb1', '#e0457b'],
  [/hair|barber|salon/i, 'Scissors', '#c9a7ff', '#8b5cf6'],
  [/beauty|cosmetic/i, 'Sparkles', '#f9a8d4', '#db2777'],
  [/bike|cycl/i, 'Bike', '#7dd3fc', '#0284c7', RENDER.bike],
  [/caf[eé]|coffee|food truck/i, 'Coffee', '#d6a77a', '#8b5a2b'],
  [/cbd|vape|smoke|tobacco/i, 'Leaf', '#86efac', '#16a34a', RENDER.cbd],
  [/electronic|gadget/i, 'Headphones', '#93c5fd', '#2563eb'],
  [/fashion|cloth|apparel/i, 'Shirt', '#5eead4', '#0d9488'],
  [/flor|flower/i, 'Flower2', '#f9a8d4', '#c026d3'],
  [/foot|shoe/i, 'Footprints', '#fdba74', '#ea580c', RENDER.footwear],
  [/furniture/i, 'Armchair', '#d6b38a', '#92643a'],
  [/gift/i, 'Gift', '#fca5a5', '#dc2626'],
  [/grocer|supermarket|food retail/i, 'ShoppingBasket', '#bef264', '#65a30d'],
  [/pharm|medic/i, 'Pill', '#67e8f9', '#0891b2'],
  [/health/i, 'HeartPulse', '#7dd3fc', '#e11d48'],
  [/home/i, 'Lamp', '#fde68a', '#d97706'],
  [/jewel|watch/i, 'Gem', '#a5b4fc', '#6d28d9', RENDER.jewellery],
  [/liquor|bottle|wine/i, 'Wine', '#c084fc', '#7e22ce'],
  [/pet|animal/i, 'PawPrint', '#fdba74', '#c2410c'],
  [/restaurant/i, 'UtensilsCrossed', '#fdba74', '#f97316', RENDER.restaurant],
  [/second hand|op shop|thrift/i, 'Recycle', '#6ee7b7', '#059669', RENDER.secondHand],
  [/sports team|team/i, 'Trophy', '#fde047', '#ca8a04', RENDER.sportsTeam],
  [/stadium|event/i, 'Ticket', '#f0abfc', '#a21caf', RENDER.stadium],
  [/sporting|outdoor/i, 'Tent', '#86efac', '#15803d'],
  [/sport|gym|fitness/i, 'Dumbbell', '#7dd3fc', '#0369a1'],
  [/tool|hardware/i, 'Hammer', '#cbd5e1', '#475569', RENDER.tools],
  [/touris|travel/i, 'Plane', '#7dd3fc', '#0ea5e9', RENDER.tourism],
  [/toy|hobb|craft/i, 'ToyBrick', '#fcd34d', '#f97316'],
  [/book|station/i, 'BookOpen', '#a5b4fc', '#4338ca'],
  [/auto|car\b|motor/i, 'Car', '#94a3b8', '#1e293b'],
  [/garden|plant/i, 'Sprout', '#bbf7d0', '#16a34a'],
  [/non-retail/i, 'Briefcase', '#94a3b8', '#05314a', RENDER.otherNonRetail],
  [/service/i, 'Briefcase', '#94a3b8', '#05314a', RENDER.services],
  [/retail/i, 'ShoppingBag', '#fdba74', '#dc841f', RENDER.otherRetail],
];

const NO_MATCH: CategoryFallback = { icon: 'Store', from: '#fdba74', to: '#dc841f' };

/** The tile drawn for a type with no photograph, or whose photograph fails. */
export function categoryFallbackFor(label: string): CategoryFallback {
  const rule = FALLBACK_RULES.find(([pattern]) => pattern.test(label));
  if (!rule) {
    return NO_MATCH;
  }
  const [, icon, from, to, render] = rule;
  return render ? { icon, from, to, render } : { icon, from, to };
}

/** The type's bundled photograph, if it has one. */
export const categoryPhotoFor = (businessTypeId: number): ImageSourcePropType | undefined =>
  IMAGE_BY_TYPE_ID[businessTypeId];
