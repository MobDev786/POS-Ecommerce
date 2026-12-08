import { t } from '../../i18n/setup';
import type { Promotion } from '../../types';

type CopyKeys = { eyebrow: string; title: string; subtitle?: string; cta: string };

/**
 * The app's own promotions, by id, and the keys their words live under. The
 * feed caches promotions as loaded, so the words are looked up when shown,
 * which keeps them in step with the chosen language.
 */
const PROMOTION_KEYS: Record<string, CopyKeys> = {
  hero_first_order: {
    eyebrow: 'home.hero.eyebrow',
    title: 'home.hero.title',
    subtitle: 'app.home.heroSubtitle',
    cta: 'home.hero.cta',
  },
  quick_groceries: {
    eyebrow: 'app.home.freshToday',
    title: 'home.headings.groceriesAtDoor',
    cta: 'app.home.shopGroceries',
  },
  quick_dinner: {
    eyebrow: 'app.home.dinnerTime',
    title: 'home.headings.dinnerSorted',
    cta: 'orders.offer.action',
  },
};

/** A promotion in the current language; one from elsewhere stays as sent. */
export function localisePromotion(promotion: Promotion): Promotion {
  const keys = PROMOTION_KEYS[promotion.id];
  if (!keys) {
    return promotion;
  }
  return {
    ...promotion,
    eyebrow: t(keys.eyebrow),
    title: t(keys.title),
    subtitle: keys.subtitle ? t(keys.subtitle) : promotion.subtitle,
    ctaLabel: t(keys.cta),
  };
}
