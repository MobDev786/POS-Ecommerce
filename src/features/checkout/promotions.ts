import type { BasketLine } from '../basket/basketSlice';
import { decodeMerchantId, decodeProductId } from '../../services/remote/mappers/common';
import { RemoteError } from '../../services/remote/httpClient';
import { lineKey } from '../basket/recipeLines';
import type { PromotionMap } from '../promotions/promotionEngine';

/**
 * The web's ValidateEcommercePromotions step: each line's discount, worked
 * out by the web's engine (promotions/promotionEngine), for the backend to
 * check before the order is placed.
 */

export type PromotionValidationBody = {
  lines: {
    productId: string;
    quantity: number;
    siteHash: string;
    outletId: string;
    clientDiscount: number;
  }[];
  clientTotalDiscount: number;
};

/**
 * `enc` suffixes an id the way every POS call wants it (see suffixId). Each
 * line names its own store: one call covers a basket of several stores.
 */
export function validationBody(
  lines: readonly BasketLine[],
  enc: (id: number | string) => string,
  discounts: PromotionMap = {},
): PromotionValidationBody {
  const euros = (line: BasketLine) => (discounts[lineKey(line)]?.amount ?? 0) / 100;
  return {
    // The same product id the sale line carries as E_ProductID, as on the web.
    lines: lines.map(line => ({
      productId: enc(decodeProductId(line.productId).productID),
      quantity: line.quantity,
      siteHash: line.siteHash ?? '',
      outletId: enc(decodeMerchantId(line.merchantId ?? '').outletID),
      clientDiscount: euros(line),
    })),
    clientTotalDiscount: Object.values(discounts).reduce((sum, promo) => sum + promo.amount, 0) / 100,
  };
}

const FAILED = 'Promotion validation failed. Please review your basket.';

type Verdict = {
  msgCode?: string;
  msgDescription?: string;
  success?: boolean;
  isValid?: boolean;
  errors?: unknown;
};

/** Throws, with the web's message, when the backend refuses the basket. */
export function assertPromotionsValid(envelope: unknown): void {
  const response = (envelope ?? {}) as Verdict & { data?: Verdict };
  const data = response.data ?? {};
  const refused =
    (response.msgCode && response.msgCode !== 'GENERAL_SUCCESS') ||
    response.success === false ||
    response.isValid === false ||
    data.success === false ||
    data.isValid === false;

  if (!refused) {
    return;
  }
  const errors = Array.isArray(data.errors) ? data.errors.join(' ') : '';
  throw new RemoteError(400, errors || response.msgDescription || data.msgDescription || FAILED);
}
