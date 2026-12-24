import type { ReactVideoSource } from 'react-native-video';
import { t } from '../../i18n/setup';

/**
 * Everything the home feed draws that the API does not serve: the grids
 * whose contents are a storefront choice rather than a query, and their
 * artwork. The category rail's pictures live in categoryArt.ts.
 */

/** The Essentials grid's product renders, which need a transparent ground. */
export const ESSENTIAL_ART: Record<string, number> = {
  supermarkets: require('../../assets/images/categories/esen2.png'),
  'school-essentials': require('../../assets/images/categories/esen1.png'),
  'essential-offers': require('../../assets/images/categories/esen3.png'),
  'essential-electronics': require('../../assets/images/categories/esen1.png'),
  wellness: require('../../assets/images/categories/esen4.png'),
  toys: require('../../assets/images/categories/esen1.png'),
};

/**
 * The "Essentials" grid — shortcuts straight into a business type's shops.
 *
 * Carried over from the web storefront, artwork included. Not part of the
 * home feed: nothing about these six comes from the catalogue, so they stay
 * out of the mapper and the gateway.
 *
 * Four map onto real business types (Storefront/GetBusinessTypes): 13
 * Groceries & Food Retail, 7 Electronics, 15 Health, 28 Toys, Hobbies &
 * Crafts. "School essentials" and "Offers" describe no type the tenant has —
 * they keep the web storefront's ids so both clients land in the same place,
 * and both want a real home once the backend has one.
 */
export type EssentialTile = {
  slug: string;
  /** English; shown through app.home.essential.<slug>. */
  name: string;
  businessTypeID: number;
  art: number;
};

export const ESSENTIAL_TILES: readonly EssentialTile[] = [
  { slug: 'supermarkets', name: 'Supermarkets', businessTypeID: 13, art: ESSENTIAL_ART.supermarkets },
  {
    slug: 'school-essentials',
    name: 'School essentials',
    businessTypeID: 23,
    art: ESSENTIAL_ART['school-essentials'],
  },
  {
    slug: 'essential-offers',
    name: 'Offers',
    businessTypeID: 29,
    art: ESSENTIAL_ART['essential-offers'],
  },
  {
    slug: 'essential-electronics',
    name: 'Electronics',
    businessTypeID: 7,
    art: ESSENTIAL_ART['essential-electronics'],
  },
  { slug: 'wellness', name: 'Wellness', businessTypeID: 15, art: ESSENTIAL_ART.wellness },
  { slug: 'toys', name: 'Toys', businessTypeID: 28, art: ESSENTIAL_ART.toys },
];

export const essentialName = (tile: EssentialTile): string =>
  t(`app.home.essential.${tile.slug}`, { defaultValue: tile.name });

/**
 * Motion for a hero slot, keyed by promotion id.
 *
 * The web storefront runs a five-second loop behind its hero. Bundled rather
 * than streamed — it starts the moment the feed does, and a banner that only
 * begins moving once the network catches up is worse than a still. Its source
 * is 1920×1080 and 10 MB; what ships here is 960×540, silent, 440 KB.
 *
 * A slot with no entry simply keeps its photograph.
 */
export const HERO_VIDEO: Record<string, ReactVideoSource> = {
  // React Native types a bundled require() as a number, while the player
  // types the same value as NodeRequire. One cast at the declaration keeps
  // every call site clean.
  hero_first_order: {
    uri: require('../../assets/video/hero.mp4') as unknown as NodeRequire,
  },
};

/** The video's first frame, held until playback has something to show. */
export const HERO_POSTER: Record<string, number> = {
  hero_first_order: require('../../assets/images/categories/hero-poster.jpg'),
};
