import type { BasketLine, BasketStore } from '../basket/basketSlice';
import type { MerchantId, ProductId } from '../../types';
import type { Money } from '../../utils/format';
import type { PromotionMap } from '../promotions/promotionEngine';
import { menuVerdict, type MenuSnapshot } from './menuCheck';
import { t } from '../../i18n/setup';

/** The web's copy for each way the check can stop an order, in the current language. */
export const PRE_ORDER_TEXT = {
  get unavailable() {
    return t('checkout.removeUnavailable');
  },
  get closed() {
    return t('checkout.storeClosedShort');
  },
  /** "<store> is closed now. It opens at <time>." — the web's two lines. */
  closedStore(store: string, opensAt: string, today: boolean) {
    const when = t(today ? 'checkout.opensAtToday' : 'checkout.opensAtLater', { time: opensAt });
    return `${t('checkout.storeClosed', { store })} ${when}`;
  },
  get pricesChanged() {
    return t('checkout.pricesChangedReview');
  },
  get failed() {
    return t('app.checkout.checkFailed');
  },
};

export type ValidateRequest = {
  lines: readonly BasketLine[];
  discounts: PromotionMap;
};

export type PreOrderDeps = {
  /** The basket by store (basketStores): every store's menu is checked. */
  stores: readonly BasketStore[];
  isTable: boolean;
  now: Date;
  /** Each line's discount, from the same basket as `stores`. */
  discounts?: PromotionMap;
  menuCheck: (request: { merchantId: MerchantId }) => Promise<MenuSnapshot>;
  /** Rejects with the backend's message when it refuses the basket. */
  validate: (request: ValidateRequest) => Promise<unknown>;
  /** New menu prices, applied to the basket as the web does. */
  onPricesChanged: (prices: Record<ProductId, Money>) => void;
};

const messageOf = (error: unknown) =>
  (error as { message?: string } | null)?.message || PRE_ORDER_TEXT.failed;

/**
 * Both order paths run this before anything is sent: a fresh menu check for
 * every store in the basket, then one promotion validation over all of it. A
 * stop comes back as the message to show.
 */
export async function runPreOrderChecks(
  deps: PreOrderDeps,
): Promise<{ ok: true } | { ok: false; message: string }> {
  for (const store of deps.stores) {
    let menu: MenuSnapshot;
    try {
      menu = await deps.menuCheck({ merchantId: store.merchantId });
    } catch (error) {
      return { ok: false, message: messageOf(error) };
    }

    const verdict = menuVerdict(store.lines, menu, { isTable: deps.isTable, now: deps.now });
    if (!verdict.ok) {
      if (verdict.priceChanges.length > 0) {
        deps.onPricesChanged(
          Object.fromEntries(verdict.priceChanges.map(change => [change.productId, change.to])) as Record<
            ProductId,
            Money
          >,
        );
      }
      const message =
        verdict.unavailable.length > 0
          ? PRE_ORDER_TEXT.unavailable
          : verdict.closed
            ? verdict.opensAt
              ? PRE_ORDER_TEXT.closedStore(store.merchantName, verdict.opensAt, verdict.opensToday ?? false)
              : PRE_ORDER_TEXT.closed
            : PRE_ORDER_TEXT.pricesChanged;
      return { ok: false, message };
    }
  }

  try {
    await deps.validate({
      lines: deps.stores.flatMap(store => store.lines),
      discounts: deps.discounts ?? {},
    });
  } catch (error) {
    return { ok: false, message: messageOf(error) };
  }
  return { ok: true };
}
