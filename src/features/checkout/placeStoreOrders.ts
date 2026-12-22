import type { DeliveryAddress } from '../addresses/addressRules';
import type { BasketStore } from '../basket/basketSlice';
import { lineKey } from '../basket/recipeLines';
import type { PromotionMap } from '../promotions/promotionEngine';
import { CHECKOUT } from '../ordersInProgress/copy';
import type { NewOrder } from '../ordersInProgress/orderRunner';
import type { OrderInProgress } from '../ordersInProgress/orderRules';
import type { MerchantId } from '../../types';
import type { PlacedTransit } from './api/checkoutApi';
import { deliveryBody } from '../../services/remote/mappers/orderCalls';

export type PlaceStoreOrdersDeps = {
  stores: readonly BasketStore[];
  discounts: PromotionMap;
  address: DeliveryAddress;
  /** PlaceTransitOrder at this store, with the promotions its lines carry. */
  placeSale(store: BasketStore, promoCodeIDs: string[]): Promise<PlacedTransit>;
  addOrder(order: NewOrder): OrderInProgress;
  removeStore(merchantId: MerchantId): void;
};

export type PlaceStoreOrdersResult = {
  placed: OrderInProgress[];
  failed: BasketStore[];
};

/**
 * Place order as the web does it: one transit order per store, one after
 * another. Each one the store took is saved as an order in progress at once
 * and its lines leave the basket; a store that fails keeps its lines, so
 * trying again places only what is left. The delivery address is kept with
 * the order and saved once the POS has created the sale.
 */
export async function placeStoreOrders(deps: PlaceStoreOrdersDeps): Promise<PlaceStoreOrdersResult> {
  const placed: OrderInProgress[] = [];
  const failed: BasketStore[] = [];
  const { address } = deps;

  for (const store of deps.stores) {
    try {
      if (!store.siteHash) {
        throw new Error(`Missing siteHash for "${store.merchantName}"`);
      }
      const discountOf = (line: BasketStore['lines'][number]) => deps.discounts[lineKey(line)];
      const promoCodeIDs = store.lines.flatMap(line => (discountOf(line)?.id ? [discountOf(line)!.id] : []));
      const sent = await deps.placeSale(store, promoCodeIDs);

      // The store has the order: save it before anything else can fail.
      const order = deps.addOrder({
        siteHash: store.siteHash,
        merchantId: store.merchantId,
        storeName: store.merchantName,
        transit: true,
        transitOrderId: sent.transitOrderId,
        orderId: sent.transitOrderId,
        salesOrderID: '',
        receiptCode: String(sent.transitOrderId),
        outletEnc: sent.outletEnc,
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
        subtotal: sent.subtotal,
        tax: sent.tax,
        discount: sent.discount,
        deliveryFee: 0,
        total: sent.total,
        promoCodeIDs,
        savings: sent.discount,
        address: [address.addressLine1, address.addressLine2, address.city].filter(Boolean).join(', '),
        phone: address.recipientPhone || '',
        delivery: deliveryBody(sent.outletEnc, store.siteHash, address, 0),
      });
      deps.removeStore(store.merchantId);
      placed.push(order);
    } catch (error) {
      if (__DEV__) {
        console.warn(`Place order failed for store ${store.siteHash}:`, error);
      }
      failed.push(store);
    }
  }
  return { placed, failed };
}

/** What the customer is told when some (or all) stores failed. */
export function failureMessage(failed: readonly BasketStore[], placedCount: number): string {
  if (placedCount === 0) {
    return CHECKOUT.genericError;
  }
  const names = failed.map((store, index) => store.merchantName || CHECKOUT.storeN(index + 1));
  return CHECKOUT.partialFailed(names.join(', '));
}
