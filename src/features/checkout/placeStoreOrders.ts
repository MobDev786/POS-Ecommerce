import type { DeliveryAddress } from '../addresses/addressRules';
import type { BasketStore } from '../basket/basketSlice';
import { lineKey } from '../basket/recipeLines';
import type { PromotionMap } from '../promotions/promotionEngine';
import { CHECKOUT } from '../ordersInProgress/copy';
import { t } from '../../i18n/setup';
import type { NewOrder } from '../ordersInProgress/orderRunner';
import type { OrderInProgress } from '../ordersInProgress/orderRules';
import type { MerchantId } from '../../types';
import type { PlacedSale } from './api/checkoutApi';

export type PlaceStoreOrdersDeps = {
  stores: readonly BasketStore[];
  discounts: PromotionMap;
  address: DeliveryAddress;
  /** PostMainSale, then PostMainSaleHelper, at this store. */
  placeSale(store: BasketStore): Promise<PlacedSale>;
  /** SaveDelivery; `saved: false` is a warning, never a failure. */
  saveDelivery(store: BasketStore, placed: PlacedSale): Promise<{ saved: boolean; message?: string }>;
  addOrder(order: NewOrder): OrderInProgress;
  removeStore(merchantId: MerchantId): void;
};

export type PlaceStoreOrdersResult = {
  placed: OrderInProgress[];
  failed: BasketStore[];
  deliveryWarning?: string;
};

/**
 * Place order as the web does it: one sale per store, one after another.
 * Each sale that exists is saved as an order in progress at once and its
 * lines leave the basket; a store that fails keeps its lines, so trying
 * again places only what is left.
 */
export async function placeStoreOrders(deps: PlaceStoreOrdersDeps): Promise<PlaceStoreOrdersResult> {
  const placed: OrderInProgress[] = [];
  const failed: BasketStore[] = [];
  let deliveryWarning: string | undefined;
  const { address } = deps;

  for (const store of deps.stores) {
    try {
      if (!store.siteHash) {
        throw new Error(`Missing siteHash for "${store.merchantName}"`);
      }
      const sale = await deps.placeSale(store);
      const discountOf = (line: BasketStore['lines'][number]) => deps.discounts[lineKey(line)];

      // The sale exists on the server: save it before anything else can fail.
      const order = deps.addOrder({
        siteHash: store.siteHash,
        merchantId: store.merchantId,
        storeName: store.merchantName,
        salesOrderID: sale.salesOrderID,
        orderId: sale.orderId,
        receiptCode: sale.receiptCode,
        outletEnc: sale.outletEnc,
        items: store.lines.map(line => {
          const gross = line.unitPrice * line.quantity;
          return {
            key: lineKey(line),
            name: line.name,
            qty: line.quantity,
            unitPrice: line.unitPrice,
            amount: Math.max(gross - Math.min(discountOf(line)?.amount ?? 0, gross), 0),
            line,
          };
        }),
        subtotal: sale.subtotal,
        tax: sale.tax,
        discount: sale.discount,
        deliveryFee: 0,
        total: sale.total,
        promoCodeIDs: store.lines.flatMap(line => (discountOf(line)?.id ? [discountOf(line)!.id] : [])),
        savings: sale.discount,
        address: [address.addressLine1, address.addressLine2, address.city].filter(Boolean).join(', '),
        phone: address.recipientPhone || '',
      });
      deps.removeStore(store.merchantId);
      placed.push(order);

      const delivery = await deps.saveDelivery(store, sale).catch((error: unknown) => ({
        saved: false,
        message: (error as { message?: string } | null)?.message,
      }));
      if (!delivery.saved) {
        deliveryWarning = delivery.message || t('app.checkout.deliveryNotSaved');
      }
    } catch (error) {
      if (__DEV__) {
        console.warn(`Place order failed for store ${store.siteHash}:`, error);
      }
      failed.push(store);
    }
  }
  return { placed, failed, deliveryWarning };
}

/** What the customer is told when some (or all) stores failed. */
export function failureMessage(failed: readonly BasketStore[], placedCount: number): string {
  if (placedCount === 0) {
    return CHECKOUT.genericError;
  }
  const names = failed.map((store, index) => store.merchantName || CHECKOUT.storeN(index + 1));
  return CHECKOUT.partialFailed(names.join(', '));
}
