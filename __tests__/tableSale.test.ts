import {
  buildTableSalePayload,
  catalogueTaxes,
  tableOrderReference,
  tableOrderTransitId,
  tableOrderTableNumber,
  type LineTax,
} from '../src/services/remote/mappers/tableSale';
import type { BasketLine } from '../src/features/basket/basketSlice';
import { lineKey } from '../src/features/basket/recipeLines';
import type { StoreWithProductsDto } from '../src/services/remote/dto';
import type { ProductId } from '../src/types';

const FIXED_UUID = () => '1234abcd-ab12-4c3d-8e9f-0123456789ab';
const SUFFIX = 'ab12-4c3d-8e9f-0123456789ab';
const NOW = 1797248499369;

/** The web's SelfCheckout body for one QA Burger (Regular) with QA Promo 10, as captured. */
const WEB_SAMPLE = {
  "BehaviorName": 1,
  "E_SalesOrderID": "",
  "receiptCode": "",
  "E_OutletID": "1&&_dc5b-4c00-9392-f625382b8e2a",
  "E_RegisterID": "-1&&_a1f3-bd33-4e1e-b607-723384cb0661",
  "SaleChannelID": 2,
  "Notes": "",
  "SalesOrderDiscountPrice": 0,
  "TotalDiscount": 0,
  "E_ParentSalesOrderID": "",
  "currentInventory": 16,
  "E_SalesOrderStatusID": "12&&_9efa-1ea9-4faf-88ed-a48e65b46643",
  "TotalPrice": 450,
  "TotalPriceExc": 381.36,
  "TotalSupplyPrice": 0,
  "TotalTax": 68.64,
  "MonitoringComment": "",
  "Products": [
    {
      "BehaviorName": 1,
      "E_SalesOrderItemID": "",
      "E_SalesOrderID": "",
      "E_ProductID": "112&&_7146-9b4b-4107-b682-603a55484e52",
      "ProductName": "QA Burger (Regular)",
      "Quantity": 1,
      "UnitPrice": 381.36,
      "BasePrice": 423.7288,
      "BaseTax": 76.27118399999999,
      "LoyaltyValue": 0,
      "TotalPrice": 450,
      "TotalTax": 68.64,
      "TotalTaxWithoutFix": 68.64,
      "E_Tax_id": "2&&_3353-3686-4b6c-b5c4-04d467bb0184",
      "ProductNote": "",
      "DiscountIsPercentage": false,
      "salesItemDiscountPercent": 0,
      "MarkupPercentage": 0,
      "SalesItemDiscount": 0,
      "currentInventory": 16,
      "isProductInventory": true,
      "supplyPrice": 0,
      "isRefund": false,
      "isOnAccount": false,
      "key": 499369001,
      "VariantName": "",
      "PriceBooks": [
        {
          "E_PriceBookID": "",
          "PriceBookName": "",
          "UnitPrice": 0
        }
      ],
      "Promotions": [
        {
          "PromoJSON": "{\"price_book_id\":\"\",\"pricebookValue\":0,\"lineItemPromotions\":{\"promotionID\":\"3&&_8430-f63a-4bb4-bbcf-12d04adebf50\",\"promotionName\":\"QA Promo 10\",\"promotionPrice\":42.37,\"promoCode\":\"\",\"promoCodeId\":\"\",\"quantity\":1,\"unit_discount\":null,\"unit_price\":423.7288,\"unit_tax\":76.27118399999999,\"unit_tax_discount\":0,\"amount\":42.37},\"AppliedPromotionDetails\":[{\"amount\":-42.37,\"description\":\"QA Promo 10\",\"id\":\"3&&_8430-f63a-4bb4-bbcf-12d04adebf50\",\"name\":\"QA Promo 10\",\"promoCode\":\"\"}],\"ReferencePromotion\":{},\"promoCodeDetail\":false,\"appliedPromoClone\":{\"id\":\"3&&_8430-f63a-4bb4-bbcf-12d04adebf50\",\"name\":\"QA Promo 10\",\"amount\":42.37,\"getAmount\":42.37,\"discountPercentage\":10,\"isPayFix\":false,\"isGetItem\":false,\"isGetFree\":false,\"isGetAmount\":false,\"isOffEntireSale\":false,\"isExistingPromotion\":true,\"promoApplyQuantity\":0,\"getQuantity\":0,\"spendAmount\":0,\"condProds\":[],\"rewardProd\":[],\"isPromoAllProd\":false,\"isGetAllProd\":false,\"promotionAllocations\":[{\"id\":\"3&&_8430-f63a-4bb4-bbcf-12d04adebf50\",\"name\":\"QA Promo 10\",\"amount\":42.37,\"quantity\":1,\"type\":\"BASIC\",\"priority\":10}],\"codeDetail\":{},\"hasMultiplePromotions\":false}}",
          "E_PromotionID": "3&&_8430-f63a-4bb4-bbcf-12d04adebf50",
          "PromotionValue": -42.37,
          "PromotionName": "QA Promo 10",
          "PromoCodes": []
        }
      ],
      "TaxComponents": [
        {
          "E_SalesOrderItemTaxID": null,
          "E_SalesOrderID": "",
          "E_SalesOrderItemID": "",
          "E_TaxId": "2&&_3353-3686-4b6c-b5c4-04d467bb0184",
          "TaxName": "GST",
          "TaxRate": 0.18,
          "Total_tax": 68.64,
          "Base_tax": 76.27118399999999,
          "IsApplied": true,
          "isFix": false,
          "indexKey": "1797248499369_5001",
          "TaxCode": "VA"
        }
      ],
      "displayPrice_index": 450,
      "indexKey": "1797248499369_1",
      "userID": 1,
      "isRecipeProduct": false,
      "recipeLineCorrelationID": null,
      "selectedRecipeExtras": [],
      "removedRecipeIngredientIDs": [],
      "isRecipeExtra": false,
      "recipeExtraItemID": null
    }
  ],
  "AmountToPay": 450,
  "Balance": 450,
  "TotalSavings": 0,
  "totalItems": 1,
  "isRefund": false,
  "TotalRefundItems": 0,
  "originalRefundTotalPrice": 0,
  "originalRefundTotalTax": 0,
  "originalCartDiscount": 0,
  "CashRegPaymentID": "-1&&_a3d9-7e20-40bc-9ad4-847001940e19",
  "indexKey": "1797248499369",
  "DeletedProds": [],
  "SellAttributes": []
};

const BURGER: BasketLine = {
  productId: '4.351.1|112&&_7146-9b4b-4107-b682-603a55484e52' as ProductId,
  name: 'QA Burger (Regular)',
  imageUrl: '',
  unitPrice: 42373,
  quantity: 1,
  stock: 16,
};
const BURGER_TAX: LineTax = {
  id: '2&&_3353-3686-4b6c-b5c4-04d467bb0184',
  name: 'GST',
  rate: 0.18,
  basePrice: 423.7288,
};
const PROMO_10 = {
  [lineKey(BURGER)]: {
    id: '3&&_8430-f63a-4bb4-bbcf-12d04adebf50',
    name: 'QA Promo 10',
    amount: 4237,
    percentage: 10,
    names: ['QA Promo 10'],
  },
};

describe('buildTableSalePayload', () => {
  it('builds exactly the body the web sends for a taxed, promoted line', () => {
    const payload = buildTableSalePayload([BURGER], 1, new Map([['112', BURGER_TAX]]), PROMO_10, FIXED_UUID, NOW);
    // The web sent channel 2 when this was captured; a table order is now Self checkout (3).
    expect(payload).toEqual({ ...WEB_SAMPLE, E_OutletID: `1&&_${SUFFIX}`, SaleChannelID: 3 });
  });

  it('sends a line the catalogue has no tax for at its own price, untaxed', () => {
    const payload = buildTableSalePayload([BURGER], 1, new Map(), {}, FIXED_UUID, NOW);
    expect(payload.Products[0]).toMatchObject({
      BasePrice: 423.73,
      UnitPrice: 423.73,
      TotalTax: 0,
      TotalPrice: 423.73,
      Promotions: [],
    });
    expect(payload.TotalPrice).toBe(423.73);
  });

  it('keeps the line price when options changed it from the catalogue price', () => {
    const withOptions = { ...BURGER, unitPrice: 47373, optionsSummary: 'Extra cheese' };
    const payload = buildTableSalePayload([withOptions], 1, new Map([['112', BURGER_TAX]]), {}, FIXED_UUID, NOW);
    expect(payload.Products[0].BasePrice).toBe(473.73);
    expect(payload.Products[0].TotalTax).toBe(85.27);
    expect(payload.Products[0].TotalPrice).toBe(559);
  });

  it('taxes the whole line for a quantity above one', () => {
    const payload = buildTableSalePayload([{ ...BURGER, quantity: 2 }], 1, new Map([['112', BURGER_TAX]]), {}, FIXED_UUID, NOW);
    expect(payload.Products[0]).toMatchObject({ UnitPrice: 847.46, TotalTax: 152.54, TotalPrice: 1000 });
    expect(payload).toMatchObject({ TotalPriceExc: 847.46, TotalTax: 152.54, TotalPrice: 1000, AmountToPay: 1000, totalItems: 2 });
  });
});

describe('catalogueTaxes', () => {
  it('reads every product, category product and variant, by bare id', () => {
    const store = {
      products: [
        {
          productID: '111&&_a',
          retailPrice: 423.7288,
          taxID: '2&&_x',
          taxName: 'GST',
          taxPercent: 18,
          variants: [{ productID: '112&&_b', retailPrice: 423.7288, taxID: '2&&_y', taxName: 'GST', taxPercent: 18 }],
        },
      ],
      productsByCategory: [
        { products: [{ productID: '107&&_c', retailPrice: 200, taxID: '1&&_z', taxName: 'Zero', taxPercent: 0 }] },
      ],
    } as unknown as StoreWithProductsDto;
    const taxes = catalogueTaxes(store);
    expect(taxes.get('112')).toEqual({ id: '2&&_y', name: 'GST', rate: 0.18, basePrice: 423.7288 });
    expect(taxes.get('111')?.id).toBe('2&&_x');
    expect(taxes.get('107')).toEqual({ id: '1&&_z', name: 'Zero', rate: 0, basePrice: 200 });
  });

  it('skips a product with no tax id', () => {
    const store = { products: [{ productID: '9&&_a', retailPrice: 5 }] } as unknown as StoreWithProductsDto;
    expect(catalogueTaxes(store).has('9')).toBe(false);
  });
});

describe('tableOrderReference', () => {
  it("names the order by SelfCheckout's transitOrderId", () => {
    expect(tableOrderReference({ success: true, transitOrderId: 29 })).toBe('#29');
  });

  it('falls back to a receipt code, and is empty with neither', () => {
    expect(tableOrderReference({ receiptCode: 'R-7' })).toBe('R-7');
    expect(tableOrderReference({ success: true })).toBe('');
  });
});

describe('tableOrderTableNumber', () => {
  it("reads the POS's name for the table from SelfCheckout's tableName", () => {
    expect(tableOrderTableNumber({ success: true, transitOrderId: 40, receiptCode: '40', tableName: 'Table 5969' })).toBe('5969');
    expect(tableOrderTableNumber({ tableName: '  Table 12 ' })).toBe('12');
  });

  it('keeps a name that is not "Table <n>" as it is', () => {
    expect(tableOrderTableNumber({ tableName: 'Patio 3' })).toBe('Patio 3');
  });

  it('is undefined without one', () => {
    expect(tableOrderTableNumber({ success: true, transitOrderId: 29 })).toBeUndefined();
    expect(tableOrderTableNumber({ tableName: '' })).toBeUndefined();
    expect(tableOrderTableNumber({ tableName: null })).toBeUndefined();
  });
});

describe('tableOrderTransitId', () => {
  it("reads SelfCheckout's transitOrderId, so the app can follow the restaurant's answer", () => {
    expect(tableOrderTransitId({ success: true, transitOrderId: 29 })).toBe(29);
    expect(tableOrderTransitId({ success: true, transitOrderId: '30' })).toBe(30);
  });

  it('is null without one', () => {
    expect(tableOrderTransitId({ success: true })).toBeNull();
    expect(tableOrderTransitId({ transitOrderId: 0 })).toBeNull();
  });
});
