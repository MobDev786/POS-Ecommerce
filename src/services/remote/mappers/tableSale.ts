import type { BasketLine } from '../../../features/basket/basketSlice';
import { lineKey } from '../../../features/basket/recipeLines';
import type { LinePromotion, PromotionMap } from '../../../features/promotions/promotionEngine';
import type { ProductDto, StoreWithProductsDto } from '../dto';
import { decodeProductId, randomUuidV4, stripIdSuffix, suffixId } from './common';
import { buildSalePayload, SALE_CHANNEL, type SaleLine, type SalePayload } from './sale';

/**
 * The SelfCheckout body for a table order, as the web sends it: each line
 * taxed at its product's own rate, the discount taken off the line's net price
 * and carried only in the line's promotion (the order's discount fields stay
 * 0). Delivery orders keep the plain sale builder.
 */

/** A product's tax and its exact net price (retailPrice), from the catalogue. */
export type LineTax = {
  /** taxID as the catalogue sent it, suffix and all. */
  id: string;
  name: string;
  /** 0.18 for 18%. */
  rate: number;
  /** retailPrice unrounded: the POS works from it, not from cents. */
  basePrice: number;
};

/** The web's PromoJSON wrapper, with the promotion as one line-item promotion. */
export type TablePromotion = {
  PromoJSON: string;
  E_PromotionID: string;
  PromotionValue: number;
  PromotionName: string;
  PromoCodes: never[];
};

export type TableSaleLine = Omit<SaleLine, 'Promotions' | 'userID'> & {
  Promotions: TablePromotion[];
  userID: number;
};

export type TableSalePayload = Omit<SalePayload, 'Products'> & {
  Products: TableSaleLine[];
  indexKey: string;
};

const round2 = (value: number) => Number(value.toFixed(2));

/** Every product the catalogue lists, its variants included, by bare id. */
export function catalogueTaxes(store: StoreWithProductsDto): Map<string, LineTax> {
  const taxes = new Map<string, LineTax>();
  const visit = (product: ProductDto) => {
    if (product.productID != null && product.taxID) {
      taxes.set(stripIdSuffix(product.productID), {
        id: product.taxID,
        name: product.taxName ?? '',
        rate: (Number(product.taxPercent) || 0) / 100,
        basePrice: Number(product.retailPrice) || 0,
      });
    }
    (product.variants ?? []).forEach(visit);
  };
  (store.products ?? []).forEach(visit);
  (store.productsByCategory ?? []).forEach(category => (category.products ?? []).forEach(visit));
  return taxes;
}

/** The web's PromoJSON, key for key, for one line's promotion. */
function promoJson(promo: LinePromotion, id: string, quantity: number, basePrice: number, baseTax: number): string {
  const amount = promo.amount / 100;
  return JSON.stringify({
    price_book_id: '',
    pricebookValue: 0,
    lineItemPromotions: {
      promotionID: id,
      promotionName: promo.name,
      promotionPrice: amount,
      promoCode: '',
      promoCodeId: '',
      quantity,
      unit_discount: null,
      unit_price: basePrice,
      unit_tax: baseTax,
      unit_tax_discount: 0,
      amount,
    },
    AppliedPromotionDetails: [{ amount: -amount, description: promo.name, id, name: promo.name, promoCode: '' }],
    ReferencePromotion: {},
    promoCodeDetail: false,
    appliedPromoClone: {
      id,
      name: promo.name,
      amount,
      getAmount: amount,
      discountPercentage: promo.percentage,
      isPayFix: false,
      isGetItem: false,
      isGetFree: false,
      isGetAmount: false,
      isOffEntireSale: false,
      isExistingPromotion: true,
      promoApplyQuantity: 0,
      getQuantity: 0,
      spendAmount: 0,
      condProds: [],
      rewardProd: [],
      isPromoAllProd: false,
      isGetAllProd: false,
      // The app's engine keeps no allocation type or priority; the web's basic promotion's.
      promotionAllocations: [{ id, name: promo.name, amount, quantity, type: 'BASIC', priority: 10 }],
      codeDetail: {},
      hasMultiplePromotions: promo.names.length > 1,
    },
  });
}

function tableLine(
  base: SaleLine,
  line: BasketLine,
  index: number,
  now: number,
  tax: LineTax | undefined,
  promo: LinePromotion | undefined,
  uuid: () => string,
): TableSaleLine {
  const quantity = line.quantity;
  // The catalogue's exact price, unless options or a recipe set the line's own.
  const basePrice = tax && Math.round(tax.basePrice * 100) === line.unitPrice ? tax.basePrice : line.unitPrice / 100;
  const rate = tax?.rate ?? 0;
  const baseTax = basePrice * rate;
  const discount = promo ? promo.amount / 100 : 0;
  const net = round2(basePrice * quantity - discount);
  const lineTax = round2(net * rate);
  const total = round2(net + lineTax);
  const promotionId = promo ? suffixId(promo.id, uuid) : '';

  return {
    ...base,
    UnitPrice: net,
    BasePrice: basePrice,
    BaseTax: baseTax,
    TotalPrice: total,
    TotalTax: lineTax,
    TotalTaxWithoutFix: lineTax,
    E_Tax_id: tax?.id ?? base.E_Tax_id,
    DiscountIsPercentage: false,
    salesItemDiscountPercent: 0,
    SalesItemDiscount: 0,
    key: Number(`${String(now).slice(-6)}${String(index + 1).padStart(3, '0')}`),
    Promotions: promo
      ? [
          {
            PromoJSON: promoJson(promo, promotionId, quantity, basePrice, baseTax),
            E_PromotionID: promotionId,
            PromotionValue: -discount,
            PromotionName: promo.name,
            PromoCodes: [],
          },
        ]
      : [],
    TaxComponents: [
      {
        ...base.TaxComponents[0],
        E_TaxId: tax?.id ?? base.TaxComponents[0].E_TaxId,
        TaxName: tax?.name ?? base.TaxComponents[0].TaxName,
        TaxRate: rate,
        Total_tax: lineTax,
        Base_tax: baseTax,
        indexKey: `${now}_${5001 + index}`,
      },
    ],
    displayPrice_index: total,
    indexKey: `${now}_${index + 1}`,
    userID: 1,
  };
}

export function buildTableSalePayload(
  lines: readonly BasketLine[],
  outletId: number,
  taxes: ReadonlyMap<string, LineTax>,
  discounts: PromotionMap = {},
  uuid: () => string = randomUuidV4,
  now: number = Date.now(),
): TableSalePayload {
  // The plain sale, undiscounted, for every field the two share.
  const { DeletedProds, SellAttributes, ...sale } = buildSalePayload(lines, outletId, uuid);
  const products = sale.Products.map((base, index) => {
    const line = lines[index];
    const tax = taxes.get(stripIdSuffix(decodeProductId(line.productId).productID));
    return tableLine(base, line, index, now, tax, discounts[lineKey(line)], uuid);
  });
  const sum = (pick: (line: TableSaleLine) => number) =>
    round2(products.reduce((total, line) => total + pick(line), 0));
  const total = sum(line => line.TotalPrice);

  return {
    ...sale,
    // Ordered from the table: Self checkout, not an online order.
    SaleChannelID: SALE_CHANNEL.selfCheckout,
    SalesOrderDiscountPrice: 0,
    TotalDiscount: 0,
    TotalPrice: total,
    TotalPriceExc: sum(line => line.UnitPrice),
    TotalTax: sum(line => line.TotalTax),
    Products: products,
    AmountToPay: total,
    Balance: total,
    TotalSavings: 0,
    indexKey: String(now),
    DeletedProds,
    SellAttributes,
  };
}

/** What the confirmation calls the order: SelfCheckout's transitOrderId. */
export function tableOrderReference(reply: Record<string, unknown>): string {
  if (reply.transitOrderId != null && reply.transitOrderId !== '') {
    return `#${reply.transitOrderId}`;
  }
  const code = reply.receiptCode ?? reply.salesOrderId ?? reply.salesOrderID ?? '';
  return String(code);
}

/**
 * The table as the POS names it, from SelfCheckout's tableName ("Table 5969"
 * gives "5969"); a name of another shape is kept whole. Undefined without one:
 * the table link's id is shown then.
 */
export function tableOrderTableNumber(reply: Record<string, unknown>): string | undefined {
  const name = typeof reply.tableName === 'string' ? reply.tableName.trim() : '';
  const number = name.replace(/^Table\s+/i, '').trim();
  return number || undefined;
}

/** SelfCheckout's transitOrderId, the id the restaurant's answer names; null without one. */
export function tableOrderTransitId(reply: Record<string, unknown>): number | null {
  const id = parseInt(String(reply.transitOrderId ?? ''), 10);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}
