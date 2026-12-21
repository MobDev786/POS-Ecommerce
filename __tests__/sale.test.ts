import {
  assertTableOrderAccepted,
  assertWaiterCallAccepted,
  buildSalePayload,
  SALE_CHANNEL,
  tableQuery,
  waiterAlertQuery,
} from '../src/services/remote/mappers/sale';
import type { BasketLine } from '../src/features/basket/basketSlice';
import { lineKey } from '../src/features/basket/recipeLines';
import type { ProductId } from '../src/types';

const FIXED_UUID = () => '1234abcd-ab12-4c3d-8e9f-0123456789ab';
const SUFFIX = 'ab12-4c3d-8e9f-0123456789ab';

// Key lists copied from the web builder (2026-12-03-web-sale-payload-reference.txt).
const ORDER_KEYS = ['BehaviorName', 'E_SalesOrderID', 'receiptCode', 'E_OutletID', 'E_RegisterID', 'SaleChannelID', 'Notes', 'SalesOrderDiscountPrice', 'TotalDiscount', 'E_ParentSalesOrderID', 'currentInventory', 'E_SalesOrderStatusID', 'TotalPrice', 'TotalPriceExc', 'TotalSupplyPrice', 'TotalTax', 'MonitoringComment', 'Products', 'AmountToPay', 'Balance', 'TotalSavings', 'totalItems', 'isRefund', 'TotalRefundItems', 'originalRefundTotalPrice', 'originalRefundTotalTax', 'originalCartDiscount', 'CashRegPaymentID', 'DeletedProds', 'SellAttributes'];
const LINE_KEYS = ['BehaviorName', 'E_SalesOrderItemID', 'E_SalesOrderID', 'E_ProductID', 'ProductName', 'Quantity', 'UnitPrice', 'BasePrice', 'BaseTax', 'LoyaltyValue', 'TotalPrice', 'TotalTax', 'TotalTaxWithoutFix', 'E_Tax_id', 'ProductNote', 'DiscountIsPercentage', 'salesItemDiscountPercent', 'MarkupPercentage', 'SalesItemDiscount', 'currentInventory', 'isProductInventory', 'supplyPrice', 'isRefund', 'isOnAccount', 'key', 'VariantName', 'PriceBooks', 'Promotions', 'TaxComponents', 'displayPrice_index', 'indexKey', 'userID', 'isRecipeProduct', 'recipeLineCorrelationID', 'selectedRecipeExtras', 'removedRecipeIngredientIDs', 'isRecipeExtra', 'recipeExtraItemID'];
const TAX_KEYS = ['E_SalesOrderItemTaxID', 'E_SalesOrderID', 'E_SalesOrderItemID', 'E_TaxId', 'TaxName', 'TaxRate', 'Total_tax', 'Base_tax', 'IsApplied', 'isFix', 'indexKey', 'TaxCode'];

const LINES: BasketLine[] = [
  {
    productId: '4.351.1|35&&_b611' as ProductId,
    name: 'Grilled Sandwich',
    imageUrl: '',
    unitPrice: 250,
    quantity: 2,
    stock: 198,
  },
  { productId: '4.351.1|36&&_c722' as ProductId, name: 'Water', imageUrl: '', unitPrice: 100, quantity: 1 },
];

describe('buildSalePayload', () => {
  const payload = buildSalePayload(LINES, 1, FIXED_UUID);

  it('suffixes a bare product id the way the backend expects', () => {
    const bare = buildSalePayload([{ ...LINES[0], productId: '4.351.1|37' as ProductId }], 1, FIXED_UUID);
    expect(bare.Products[0].E_ProductID).toBe('37&&_ab12-4c3d-8e9f-0123456789ab');
  });

  it('totals the basket in euros', () => {
    expect(payload.TotalPrice).toBe(6);
    expect(payload.AmountToPay).toBe(6);
    expect(payload.Balance).toBe(6);
    expect(payload.totalItems).toBe(3);
    expect(payload.currentInventory).toBe(198);
  });

  it('sends each line the way the web does', () => {
    expect(payload.Products[0]).toMatchObject({
      E_ProductID: '35&&_b611',
      ProductName: 'Grilled Sandwich',
      Quantity: 2,
      BasePrice: 2.5,
      UnitPrice: 5,
      TotalPrice: 5,
      TotalTax: 0,
      E_Tax_id: '2&&_4fd7-e879-4321-990c-fe7fe5837576',
      currentInventory: 198,
      isRecipeProduct: false,
      recipeLineCorrelationID: null,
    });
    expect(payload.Products[1].currentInventory).toBe(0);
  });

  it('is an online order: sale channel 2', () => {
    expect(payload.SaleChannelID).toBe(SALE_CHANNEL.online);
    expect(SALE_CHANNEL).toEqual({ pos: 1, online: 2, selfCheckout: 3 });
  });

  it('carries the fixed register, payment and status ids and the outlet', () => {
    expect(payload).toMatchObject({
      BehaviorName: 1,
      SaleChannelID: 2,
      E_RegisterID: '-1&&_a1f3-bd33-4e1e-b607-723384cb0661',
      CashRegPaymentID: '-1&&_a3d9-7e20-40bc-9ad4-847001940e19',
      E_SalesOrderStatusID: '12&&_9efa-1ea9-4faf-88ed-a48e65b46643',
      E_OutletID: `1&&_${SUFFIX}`,
    });
  });

  it('has every field the web builder sends', () => {
    expect(Object.keys(payload).sort()).toEqual([...ORDER_KEYS].sort());
    expect(Object.keys(payload.Products[0]).sort()).toEqual([...LINE_KEYS].sort());
    expect(Object.keys(payload.Products[0].TaxComponents[0]).sort()).toEqual([...TAX_KEYS].sort());
  });
});

describe('tableQuery', () => {
  it('suffixes and encodes the table and floor', () => {
    expect(tableQuery({ siteHash: 'D5FaTazsmwM^', tableId: 39, floorId: 20 }, FIXED_UUID)).toBe(
      `?sitehash=D5FaTazsmwM%5E&tableid=39%26%26_${SUFFIX}&floorid=20%26%26_${SUFFIX}`,
    );
  });

  it('leaves the floor out when there is none', () => {
    expect(tableQuery({ siteHash: 'h', tableId: 39, floorId: null }, FIXED_UUID)).toBe(
      `?sitehash=h&tableid=39%26%26_${SUFFIX}`,
    );
  });
});

describe('assertTableOrderAccepted', () => {
  it("throws the backend's message when the order was refused", () => {
    expect(() =>
      assertTableOrderAccepted({
        msgCode: 'GENERAL_SUCCESS',
        data: { success: false, message: 'Kitchen closed' },
      }),
    ).toThrow('Kitchen closed');
  });

  it('falls back to the standard message', () => {
    expect(() => assertTableOrderAccepted({ data: { success: false } })).toThrow(
      'Your order could not be sent to the table.',
    );
  });

  it('throws msgDescription for a failure code', () => {
    expect(() => assertTableOrderAccepted({ msgCode: 'ERROR', msgDescription: 'X' })).toThrow('X');
  });

  it('accepts a successful order', () => {
    expect(() => assertTableOrderAccepted({ msgCode: 'GENERAL_SUCCESS', data: {} })).not.toThrow();
  });
});

describe('recipe lines in the sale', () => {
  const recipeLine: BasketLine = {
    productId: '4.351.1|31' as ProductId,
    name: 'Cheese Burger',
    imageUrl: '',
    unitPrice: 900,
    quantity: 2,
    optionsSummary: '+ Fries, No tomato',
    recipe: {
      key: '31@D5FaTazsmwM^:1::72',
      correlationId: 45268418,
      removedIngredientIds: ['72&&_b'],
      removedIngredientNames: ['Tomato'],
      extras: [
        { productId: '2&&_p', name: 'Fries', recipeExtraItemId: '150&&_i', quantity: 2, extraPrice: 150, price: 150 },
      ],
    },
  };
  const extraLine: BasketLine = {
    productId: '4.351.1|2' as ProductId,
    name: 'Fries',
    imageUrl: '',
    unitPrice: 150,
    quantity: 2,
    recipeExtra: { parentKey: '31@D5FaTazsmwM^:1::72', correlationId: 45268418, recipeExtraItemId: '150&&_i' },
  };
  const [recipe, extra] = buildSalePayload([recipeLine, extraLine], 1, FIXED_UUID).Products;

  it('sends a recipe line with its correlation id, removals and extras in euros', () => {
    expect(recipe).toMatchObject({
      E_ProductID: `31&&_${SUFFIX}`,
      BasePrice: 9,
      ProductNote: '+ Fries, No tomato',
      isRecipeProduct: true,
      recipeLineCorrelationID: 45268418,
      removedRecipeIngredientIDs: ['72&&_b'],
      selectedRecipeExtras: [
        { productID: '2&&_p', productName: 'Fries', recipeExtraItemID: '150&&_i', quantity: 2, extraPrice: 1.5, price: 1.5 },
      ],
      isRecipeExtra: false,
      recipeExtraItemID: null,
    });
  });

  it('sends an extra as its own line tied to the recipe line', () => {
    expect(extra).toMatchObject({
      E_ProductID: `2&&_${SUFFIX}`,
      UnitPrice: 3,
      isRecipeProduct: false,
      isRecipeExtra: true,
      recipeLineCorrelationID: 45268418,
      recipeExtraItemID: '150&&_i',
      selectedRecipeExtras: [],
      removedRecipeIngredientIDs: [],
    });
  });

  it('sends a recipe line with no choices as a plain line', () => {
    const plainRecipe = {
      ...recipeLine,
      optionsSummary: undefined,
      recipe: { ...recipeLine.recipe!, correlationId: null, removedIngredientIds: [], removedIngredientNames: [], extras: [] },
    };
    const [line] = buildSalePayload([plainRecipe], 1, FIXED_UUID).Products;
    expect(line).toMatchObject({ isRecipeProduct: false, recipeLineCorrelationID: null, ProductNote: '' });
  });
});

describe('buildSalePayload with discounts', () => {
  const [sandwich, water] = LINES;
  const discounts = {
    [lineKey(sandwich)]: { id: '1&&_a', name: 'Sep Offer', amount: 250, percentage: 50, names: ['Sep Offer'] },
  };
  const sale = buildSalePayload(LINES, 1, FIXED_UUID, discounts);

  it("puts each line's discount and its promotion on the line, as the web does", () => {
    expect(sale.Products[0]).toMatchObject({
      SalesItemDiscount: 2.5,
      DiscountIsPercentage: true,
      salesItemDiscountPercent: 0,
      Promotions: [
        { E_PromotionID: '1&&_a', PromotionName: 'Sep Offer', DiscountAmount: 2.5, IsPercentage: true, DiscountPercentage: 50 },
      ],
    });
    expect(sale.Products[1]).toMatchObject({ SalesItemDiscount: 0, DiscountIsPercentage: false, Promotions: [] });
  });

  it('takes the discount off the order total', () => {
    expect(sale).toMatchObject({ TotalDiscount: 2.5, SalesOrderDiscountPrice: 2.5, TotalSavings: 2.5, AmountToPay: 3.5, TotalPrice: 3.5, Balance: 3.5 });
    expect(water).toBeDefined();
  });
});

describe('waiterAlertQuery', () => {
  it('sends the table, floor and outlet, suffixed and encoded, as the API takes them', () => {
    expect(
      waiterAlertQuery({ siteHash: 'D5FaTazsmwM^', tableId: 39, floorId: 20, outletId: 1 }, FIXED_UUID),
    ).toBe(
      `?sitehash=D5FaTazsmwM%5E&tableid=39%26%26_${SUFFIX}&floorid=20%26%26_${SUFFIX}&outletid=1%26%26_${SUFFIX}`,
    );
  });

  it('leaves the floor out when there is none', () => {
    expect(waiterAlertQuery({ siteHash: 'h', tableId: 39, floorId: null, outletId: 1 }, FIXED_UUID)).toBe(
      `?sitehash=h&tableid=39%26%26_${SUFFIX}&outletid=1%26%26_${SUFFIX}`,
    );
  });
});

describe('assertWaiterCallAccepted', () => {
  it('returns the call id when the restaurant took the call', () => {
    expect(assertWaiterCallAccepted({ success: true, waiterCallId: 15 })).toBe(15);
  });

  it('refuses a call the server answered without an id (no call was made)', () => {
    expect(() => assertWaiterCallAccepted({ success: true, waiterCallId: null })).toThrow();
  });

  it('refuses success: false, with the server message when there is one', () => {
    expect(() => assertWaiterCallAccepted({ success: false, message: 'Table not found' })).toThrow(
      'Table not found',
    );
  });

  it('refuses an error envelope', () => {
    expect(() =>
      assertWaiterCallAccepted({ msgCode: 'GENERAL_ERROR', msgDescription: 'Error Occured' }),
    ).toThrow('Error Occured');
  });
});
