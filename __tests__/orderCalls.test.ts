import {
  assertSellOk,
  idNumber,
  parseSellBody,
  paymentBody,
  statusBody,
  transitOrderBody,
  transitOrderIdOf,
  deliveryBody,
} from '../src/services/remote/mappers/orderCalls';
import type { DeliveryAddress } from '../src/features/addresses/addressRules';

const enc = (id: number | string) => `${id}&&_x`;

describe('parseSellBody', () => {
  it('parses a body sent back as a JSON string', () => {
    expect(parseSellBody('{"msgCode":"GENERAL_SUCCESS","data":{"result":"5&&_a"}}')).toEqual({
      msgCode: 'GENERAL_SUCCESS',
      data: { result: '5&&_a' },
    });
  });

  it('passes an object through, and makes an unreadable string null', () => {
    expect(parseSellBody({ a: 1 })).toEqual({ a: 1 });
    expect(parseSellBody('not json')).toBeNull();
    expect(parseSellBody('')).toBeNull();
  });
});

describe('idNumber', () => {
  it('reads the number before the suffix', () => {
    expect(idNumber('123&&_x')).toBe(123);
    expect(idNumber(77)).toBe(77);
    expect(idNumber(undefined)).toBeNaN();
  });
});

describe('paymentBody', () => {
  it('pays the store total by the fixed payment type', () => {
    expect(paymentBody('456&&_y', 12.5)).toEqual({
      BehaviorName: 1,
      SalesOrderID: '456&&_y',
      PaymentTypeID: '1&&_6f68-192a-4ec0-adef-2004d3fc81e6',
      PaymentAmount: 12.5,
      CustomerID: '',
      CashRegPaymentID: '-1&&_a3d9-7e20-40bc-9ad4-847001940e19',
    });
  });
});

describe('statusBody', () => {
  it("sends the order's promotion ids and its savings", () => {
    const body = statusBody({ salesOrderID: '4&&_y', outletEnc: '1&&_o', total: 3.5 }, 6, enc, { ids: ['1&&_a'], savings: 2.5 });
    expect(body).toMatchObject({ PromoCodeID: ['1&&_a'], TotalSavings: 2.5, Balance: 3.5 });
  });

  it('posts the encoded status for the order', () => {
    expect(statusBody({ salesOrderID: '456&&_y', outletEnc: '1&&_o', total: 12.5 }, 6, enc)).toEqual({
      BehaviorName: 3,
      SalesOrderID: '456&&_y',
      SalesOrderStatusID: '6&&_x',
      CreditAmount: 0,
      PromoCodeID: [],
      OutletID: '1&&_o',
      TotalSavings: 0,
      Balance: 12.5,
      Change: 0,
      ActionLog: [],
    });
  });
});

describe('assertSellOk', () => {
  it('passes success or a body without a code, and throws a failure code', () => {
    expect(() => assertSellOk({ msgCode: 'GENERAL_SUCCESS' }, 'x')).not.toThrow();
    expect(() => assertSellOk(null, 'x')).not.toThrow();
    expect(() => assertSellOk({ msgCode: 'GENERAL_ERROR', msgDescription: 'Bad' }, 'x')).toThrow('Bad');
    expect(() => assertSellOk({ msgCode: 'GENERAL_ERROR' }, 'Fallback')).toThrow('Fallback');
  });
});

describe('PlaceTransitOrder (the web transit flow)', () => {
  const sale = { AmountToPay: 16.45, Products: [] } as never;

  it('sends the sale, and the payment and status the POS posts once it accepts', () => {
    expect(
      transitOrderBody({ sale, outletEnc: '1&&_o', total: 16.45, promoCodeIDs: ['3&&_p'], savings: 1.5, orderType: 'Delivery' }),
    ).toEqual({
      Sale: sale,
      Payment: {
        BehaviorName: 1,
        SalesOrderID: '',
        PaymentTypeID: '1&&_6f68-192a-4ec0-adef-2004d3fc81e6',
        PaymentAmount: 16.45,
        CustomerID: '',
        CashRegPaymentID: '-1&&_a3d9-7e20-40bc-9ad4-847001940e19',
      },
      Status: {
        BehaviorName: 3,
        SalesOrderID: '',
        SalesOrderStatusID: '',
        CreditAmount: 0,
        PromoCodeID: ['3&&_p'],
        OutletID: '1&&_o',
        TotalSavings: 1.5,
        Balance: 16.45,
        Change: 0,
        ActionLog: [],
      },
      OrderType: 'Delivery',
    });
  });

  it('is placed only with GENERAL_SUCCESS and a transit id above 0', () => {
    expect(transitOrderIdOf({ msgCode: 'GENERAL_SUCCESS', data: 24 })).toBe(24);
    expect(transitOrderIdOf({ msgCode: 'GENERAL_SUCCESS', data: '24' })).toBe(24);
    expect(() => transitOrderIdOf({ msgCode: 'GENERAL_SUCCESS', data: 0 })).toThrow('Your order could not be placed.');
    expect(() => transitOrderIdOf({ msgCode: 'FAILED', msgDescription: 'Store closed', data: 24 })).toThrow('Store closed');
    expect(() => transitOrderIdOf(null)).toThrow();
  });

  it('keeps the delivery body for later, without a sale id', () => {
    const address = {
      recipientName: 'Sam',
      recipientPhone: '+356 7900 0000',
      addressLine1: 'Main St 1',
      city: 'Valletta',
      notes: 'Ring twice',
    } as DeliveryAddress;
    expect(deliveryBody('1&&_o', 'hashA', address, 2.5)).toEqual({
      outletID: '1&&_o',
      siteHash: 'hashA',
      recipientName: 'Sam',
      recipientPhone: '+356 7900 0000',
      addressLine1: 'Main St 1',
      addressLine2: null,
      city: 'Valletta',
      postalCode: null,
      latitude: null,
      longitude: null,
      deliveryFee: 2.5,
      deliveryNotes: 'Ring twice',
    });
  });
});
