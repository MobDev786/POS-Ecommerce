import type { Merchant } from '../../types';
import { t } from '../../i18n/setup';

/** "Open until 23:55", "Open now", "Closed now · opens at 17:00" or "Closed". */
export function openingText(merchant: Pick<Merchant, 'isOpen' | 'closesAt' | 'opensAt' | 'opensToday'>): string {
  if (merchant.isOpen) {
    return merchant.closesAt ? t('market.openUntil', { time: merchant.closesAt }) : t('brand.filter.openNow');
  }
  const opens = opensTodayText(merchant);
  return opens ? `${t('restaurantPage.closedNow')} · ${opens}` : t('restaurantPage.closed');
}

/** "opens at 17:00" when a closed store opens later today; null otherwise. */
export function opensTodayText(merchant: Pick<Merchant, 'isOpen' | 'opensAt' | 'opensToday'>): string | null {
  return !merchant.isOpen && merchant.opensAt && merchant.opensToday
    ? t('restaurantPage.opensAtToday', { time: merchant.opensAt })
    : null;
}

/**
 * Why a closed store's items cannot go in the basket: "Marks Cafe is closed
 * now." plus, when it opens later today, "opens at 17:00". Null while open.
 */
export function closedStoreNotice(
  merchant: Pick<Merchant, 'name' | 'isOpen' | 'opensAt' | 'opensToday'>,
): { title: string; opens: string | null } | null {
  if (merchant.isOpen) {
    return null;
  }
  return { title: t('checkout.storeClosed', { store: merchant.name }), opens: opensTodayText(merchant) };
}
