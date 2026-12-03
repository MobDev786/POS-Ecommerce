import {
  assertTableOrderAccepted,
  buildSalePayload,
  tableQuery,
} from '../src/services/remote/mappers/sale';
import type { BasketLine } from '../src/features/basket/basketSlice';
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
