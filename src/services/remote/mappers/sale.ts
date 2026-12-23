import type { BasketLine } from '../../../features/basket/basketSlice';
import { lineKey } from '../../../features/basket/recipeLines';
import type { LinePromotion, PromotionMap } from '../../../features/promotions/promotionEngine';
import { RemoteError } from '../httpClient';
import { t } from '../../../i18n/setup';
import { decodeProductId, randomUuidV4, suffixId } from './common';
import { ORDER_STATUS } from '../../../constants/orderStatus';

/**
 * The sale payload the POS accepts, ported field for field from the web
 * storefront's builder (docs/superpowers/specs/2026-12-03-web-sale-payload-
 * reference.txt). The backend validates exactly this shape, so nothing is
 * renamed or dropped — values the app has no source for are sent as the web
 * sends them.
 *
 * Simple products only for now: recipe fields carry the web's empty defaults.
 * Products carry no tax data from the catalogue, so the rate is 0 and the tax
 * id the web's default, as on the web.
 */

const DEFAULT_TAX_ID = '2&&_4fd7-e879-4321-990c-fe7fe5837576';
const REGISTER_ID = '-1&&_a1f3-bd33-4e1e-b607-723384cb0661';
const CASH_REG_PAYMENT_ID = '-1&&_a3d9-7e20-40bc-9ad4-847001940e19';
/** A new sale goes in In Progress, waiting for the restaurant. */
const ORDER_STATUS_ID = `${ORDER_STATUS.InProgress}&&_9efa-1ea9-4faf-88ed-a48e65b46643`;
/** Constant in the web builder; kept for parity. */
const LINE_KEY = 39444212;
/** The web strips "(+ extra, - removal)" suffixes from names; simple names pass. */
const cleanName = (name: string) => {
  const match = /^(.*?)\s*\(([^()]*)\)\s*$/.exec(name);
  return match && /(^|,\s*)[+-]\s/.test(match[2]) ? match[1] : name;
};

const round2 = (value: number) => Number(value.toFixed(2));
const indexKey = () => `${Date.now()}_${Math.floor(Math.random() * 1e4)}`;

export type SaleTaxComponent = {
  E_SalesOrderItemTaxID: null;
  E_SalesOrderID: string;
  E_SalesOrderItemID: string;
  E_TaxId: string;
  TaxName: string;
  TaxRate: number;
  Total_tax: number;
  Base_tax: number;
  IsApplied: boolean;
  isFix: boolean;
  indexKey: string;
  TaxCode: string;
};

export type SalePromotion = {
  E_PromotionID: string;
  PromotionName: string;
  DiscountAmount: number;
  IsPercentage: boolean;
  DiscountPercentage: number;
};

export type SaleLine = {
  BehaviorName: number;
  E_SalesOrderItemID: string;
  E_SalesOrderID: string;
  E_ProductID: string;
  ProductName: string;
  Quantity: number;
  UnitPrice: number;
  BasePrice: number;
  BaseTax: number;
  LoyaltyValue: number;
  TotalPrice: number;
  TotalTax: number;
  TotalTaxWithoutFix: number;
  E_Tax_id: string;
  ProductNote: string;
  DiscountIsPercentage: boolean;
  salesItemDiscountPercent: number;
  MarkupPercentage: number;
  SalesItemDiscount: number;
  currentInventory: number;
  isProductInventory: boolean;
  supplyPrice: number;
  isRefund: boolean;
  isOnAccount: boolean;
  key: number;
  VariantName: string;
  PriceBooks: { E_PriceBookID: string; PriceBookName: string; UnitPrice: number }[];
  Promotions: SalePromotion[];
  TaxComponents: SaleTaxComponent[];
  displayPrice_index: number;
  indexKey: string;
  userID: string;
  isRecipeProduct: boolean;
  recipeLineCorrelationID: number | null;
  selectedRecipeExtras: {
    productID: string;
    productName: string;
    recipeExtraItemID: string;
    quantity: number;
    extraPrice: number;
    price: number;
  }[];
  removedRecipeIngredientIDs: string[];
  isRecipeExtra: boolean;
  recipeExtraItemID: string | null;
};

/** Where an order came from, as the backend's SaleChannelID: the till, the online shop, or a table's self checkout. */
export const SALE_CHANNEL = { pos: 1, online: 2, selfCheckout: 3 } as const;

export type SalePayload = {
  BehaviorName: number;
  E_SalesOrderID: string;
  receiptCode: string;
  E_OutletID: string;
  E_RegisterID: string;
  SaleChannelID: number;
  Notes: string;
  SalesOrderDiscountPrice: number;
  TotalDiscount: number;
  E_ParentSalesOrderID: string;
  currentInventory: number;
  E_SalesOrderStatusID: string;
  TotalPrice: number;
  TotalPriceExc: number;
  TotalSupplyPrice: number;
  TotalTax: number;
  MonitoringComment: string;
  Products: SaleLine[];
  AmountToPay: number;
  Balance: number;
  TotalSavings: number;
  totalItems: number;
  isRefund: boolean;
  TotalRefundItems: number;
  originalRefundTotalPrice: number;
  originalRefundTotalTax: number;
  originalCartDiscount: number;
  CashRegPaymentID: string;
  DeletedProds: never[];
  SellAttributes: never[];
};

function toSaleLine(line: BasketLine, uuid: () => string, promo?: LinePromotion): SaleLine {
  // The app keeps prices in cents; the POS wants euros.
  const basePrice = line.unitPrice / 100;
  const quantity = line.quantity;
  const taxRate = 0;
  const unitPrice = basePrice * quantity;
  const tax = unitPrice * taxRate;
  const total = unitPrice + tax;
  const discount = promo ? promo.amount / 100 : 0;

  return {
    BehaviorName: 1,
    E_SalesOrderItemID: '',
    E_SalesOrderID: '',
    // App ids are bare; the POS wants them suffixed like every table call.
    E_ProductID: suffixId(decodeProductId(line.productId).productID, uuid),
    ProductName: cleanName(line.name),
    Quantity: quantity,
    UnitPrice: unitPrice,
    BasePrice: basePrice,
    BaseTax: basePrice * taxRate,
    LoyaltyValue: 0,
    TotalPrice: total,
    TotalTax: tax,
    TotalTaxWithoutFix: tax,
    E_Tax_id: DEFAULT_TAX_ID,
    ProductNote: line.optionsSummary ?? '',
    DiscountIsPercentage: Boolean(promo?.percentage),
    salesItemDiscountPercent: 0,
    MarkupPercentage: 0,
    SalesItemDiscount: discount,
    currentInventory: line.stock ?? 0,
    isProductInventory: true,
    supplyPrice: 0,
    isRefund: false,
    isOnAccount: false,
    key: LINE_KEY,
    VariantName: '',
    PriceBooks: [{ E_PriceBookID: '', PriceBookName: '', UnitPrice: 0 }],
    // The line's primary promotion only, as the web sends it.
    Promotions: promo
      ? [
          {
            E_PromotionID: promo.id,
            PromotionName: promo.name,
            DiscountAmount: discount,
            IsPercentage: Boolean(promo.percentage),
            DiscountPercentage: promo.percentage,
          },
        ]
      : [],
    TaxComponents: [
      {
        E_SalesOrderItemTaxID: null,
        E_SalesOrderID: '',
        E_SalesOrderItemID: '',
        E_TaxId: '',
        TaxName: 'VAT',
        TaxRate: taxRate,
        Total_tax: tax,
        Base_tax: basePrice * taxRate,
        IsApplied: true,
        isFix: false,
        indexKey: indexKey(),
        TaxCode: 'VA',
      },
    ],
    displayPrice_index: total,
    indexKey: indexKey(),
    userID: '1',
    ...recipeFields(line),
  };
}

/**
 * The web builder's recipe fields. A recipe line carries its removals and
 * extras; each extra also goes as its own line, tied to the recipe line by
 * the correlation id. A recipe ordered unchanged goes as a plain line.
 */
function recipeFields(line: BasketLine) {
  const { recipe, recipeExtra } = line;
  return {
    isRecipeProduct: recipe?.correlationId != null,
    recipeLineCorrelationID: recipe?.correlationId ?? recipeExtra?.correlationId ?? null,
    selectedRecipeExtras: (recipe?.extras ?? []).map(extra => ({
      productID: extra.productId,
      productName: extra.name,
      recipeExtraItemID: extra.recipeExtraItemId,
      quantity: extra.quantity,
      extraPrice: extra.extraPrice / 100,
      price: extra.price / 100,
    })),
    removedRecipeIngredientIDs: recipe?.removedIngredientIds ?? [],
    isRecipeExtra: Boolean(recipeExtra),
    recipeExtraItemID: recipeExtra?.recipeExtraItemId ?? null,
  };
}

export function buildSalePayload(
  lines: readonly BasketLine[],
  outletId: number,
  uuid: () => string = randomUuidV4,
  discounts: PromotionMap = {},
): SalePayload {
  const products = lines.map(line => toSaleLine(line, uuid, discounts[lineKey(line)]));
  const sum = (pick: (line: SaleLine) => number) =>
    products.reduce((total, line) => total + pick(line), 0);

  const discount = round2(sum(line => line.SalesItemDiscount));
  const total = round2(sum(line => line.UnitPrice) - discount);

  return {
    BehaviorName: 1,
    E_SalesOrderID: '',
    receiptCode: '',
    E_OutletID: suffixId(outletId, uuid),
    E_RegisterID: REGISTER_ID,
    SaleChannelID: SALE_CHANNEL.online,
    Notes: '',
    SalesOrderDiscountPrice: discount,
    TotalDiscount: discount,
    E_ParentSalesOrderID: '',
    currentInventory: sum(line => line.currentInventory),
    E_SalesOrderStatusID: ORDER_STATUS_ID,
    TotalPrice: total,
    TotalPriceExc: total,
    TotalSupplyPrice: 0,
    TotalTax: sum(line => line.TotalTax),
    MonitoringComment: '',
    Products: products,
    AmountToPay: total,
    Balance: total,
    TotalSavings: discount,
    totalItems: lines.reduce((count, line) => count + line.quantity, 0),
    isRefund: false,
    TotalRefundItems: 0,
    originalRefundTotalPrice: 0,
    originalRefundTotalTax: 0,
    originalCartDiscount: 0,
    CashRegPaymentID: CASH_REG_PAYMENT_ID,
    DeletedProds: [],
    SellAttributes: [],
  };
}

/** The query string every table call carries; ids freshly suffixed. */
export function tableQuery(
  table: { siteHash: string; tableId: number; floorId: number | null },
  uuid: () => string = randomUuidV4,
): string {
  const parts = [
    `sitehash=${encodeURIComponent(table.siteHash)}`,
    `tableid=${encodeURIComponent(suffixId(table.tableId, uuid))}`,
  ];
  if (table.floorId) {
    parts.push(`floorid=${encodeURIComponent(suffixId(table.floorId, uuid))}`);
  }
  return `?${parts.join('&')}`;
}

/** WaiterCall/WaiterAlert's query: the table's, plus its outlet. */
export function waiterAlertQuery(
  table: { siteHash: string; tableId: number; floorId: number | null; outletId: number },
  uuid: () => string = randomUuidV4,
): string {
  return `${tableQuery(table, uuid)}&outletid=${encodeURIComponent(suffixId(table.outletId, uuid))}`;
}

type WaiterCallReply = {
  success?: boolean;
  waiterCallId?: number | null;
  message?: string;
  msgCode?: string;
  msgDescription?: string;
};

/**
 * WaiterAlert answers {"success":true,"waiterCallId":15}. A call counts only
 * with an id: an unknown table also says success, but with waiterCallId null.
 */
export function assertWaiterCallAccepted(reply: unknown): number {
  const response = (reply ?? {}) as WaiterCallReply;
  if (response.msgCode && response.msgCode !== 'GENERAL_SUCCESS') {
    throw new RemoteError(400, response.msgDescription?.trim() || t('app.callWaiter.failed'));
  }
  if (response.success === false || typeof response.waiterCallId !== 'number') {
    throw new RemoteError(400, response.message?.trim() || t('app.callWaiter.failed'));
  }
  return response.waiterCallId;
}


type TableOrderEnvelope = {
  msgCode?: string;
  msgDescription?: string;
  data?: { success?: boolean; message?: string } & Record<string, unknown>;
};

/**
 * A table order is refused in two ways: a failure code, or GENERAL_SUCCESS
 * with `data.success === false` (the web checks the latter). Either throws.
 * Returns the response's data for the caller to read a reference from.
 */
export function assertTableOrderAccepted(envelope: unknown): Record<string, unknown> {
  const response = (envelope ?? {}) as TableOrderEnvelope;

  if (response.msgCode && response.msgCode !== 'GENERAL_SUCCESS') {
    throw new RemoteError(400, response.msgDescription?.trim() || t('app.dineIn.tableOrderFailed'));
  }

  const data = response.data ?? (response as Record<string, unknown>);
  if ((data as { success?: boolean }).success === false) {
    throw new RemoteError(400, String((data as { message?: string }).message || t('app.dineIn.tableOrderFailed')));
  }

  return data as Record<string, unknown>;
}
