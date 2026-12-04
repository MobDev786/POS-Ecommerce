import { assertPromotionsValid, validationBody } from '../src/features/checkout/promotions';
import type { BasketLine } from '../src/features/basket/basketSlice';
import { lineKey } from '../src/features/basket/recipeLines';
import type { ProductId } from '../src/types';

const enc = (id: number | string) => `${id}&&_x`;

describe('validationBody', () => {
  it("sends every line with the web's fields and no client discount", () => {
    const lines: BasketLine[] = [
      { productId: '4-351-1|31' as ProductId, name: 'Burger', imageUrl: '', unitPrice: 900, quantity: 2 },
      {
        productId: '4-351-1|55' as ProductId,
        name: 'Cheese',
        imageUrl: '',
        unitPrice: 50,
        quantity: 2,
        recipeExtra: { parentKey: 'k', correlationId: 1, recipeExtraItemId: 'x' },
      },
    ];
    expect(validationBody(lines, 'D5Fa+Taz^', 1, enc)).toEqual({
      lines: [
        { productId: '31&&_x', quantity: 2, siteHash: 'D5Fa+Taz^', outletId: '1&&_x', clientDiscount: 0 },
        { productId: '55&&_x', quantity: 2, siteHash: 'D5Fa+Taz^', outletId: '1&&_x', clientDiscount: 0 },
      ],
      clientTotalDiscount: 0,
    });
  });
});

describe('assertPromotionsValid', () => {
  it('passes a success answer', () => {
    expect(() => assertPromotionsValid({ msgCode: 'GENERAL_SUCCESS', data: { isValid: true } })).not.toThrow();
  });

  it('fails on a failure code, with its description', () => {
    expect(() => assertPromotionsValid({ msgCode: 'GENERAL_ERROR', msgDescription: 'Nope' })).toThrow('Nope');
  });

  it('fails on success: false, top level or in data', () => {
    expect(() => assertPromotionsValid({ success: false, msgDescription: 'Top' })).toThrow('Top');
    expect(() => assertPromotionsValid({ msgCode: 'GENERAL_SUCCESS', data: { success: false, msgDescription: 'In data' } })).toThrow(
      'In data',
    );
  });

  it('fails on isValid: false, joining the listed errors', () => {
    expect(() =>
      assertPromotionsValid({ msgCode: 'GENERAL_SUCCESS', data: { isValid: false, errors: ['Promo ended.', 'Limit reached.'] } }),
    ).toThrow('Promo ended. Limit reached.');
    expect(() => assertPromotionsValid({ isValid: false })).toThrow(
      'Promotion validation failed. Please review your basket.',
    );
  });
});

describe('validationBody with discounts', () => {
  it("sends each line's discount and the total, in euros", () => {
    const phone: BasketLine = { productId: '20.348.1|51' as ProductId, name: 'S26', imageUrl: '', unitPrice: 30300000, quantity: 1 };
    const water: BasketLine = { productId: '20.348.1|52' as ProductId, name: 'Water', imageUrl: '', unitPrice: 100, quantity: 1 };
    const discounts = { [lineKey(phone)]: { id: '1&&_a', name: 'Sep Offer', amount: 15150000, percentage: 50, names: ['Sep Offer'] } };
    const body = validationBody([phone, water], 'h', 1, enc, discounts);
    expect(body.lines.map(line => line.clientDiscount)).toEqual([151500, 0]);
    expect(body.clientTotalDiscount).toBe(151500);
  });
});
