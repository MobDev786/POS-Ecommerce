import {
  assertSellOk,
  helperBody,
  helperSalesOrderId,
  idNumber,
  parseSellBody,
  paymentBody,
  saveDeliveryBody,
  statusBody,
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

describe('helperBody', () => {
  it("carries the sale's data with the fixed ids and DI_COPY", () => {
    const sale = { result: '123&&_x', receiptCode: 'R-9', TotalPrice: 12.5 };
    expect(helperBody(sale, '1&&_o')).toEqual({
      result: '123&&_x',
      receiptCode: 'R-9',
      TotalPrice: 12.5,
      E_OutletID: '1&&_o',
      E_RegisterID: '-1&&_a1f3-bd33-4e1e-b607-723384cb0661',
      CashRegPaymentID: '-1&&_a3d9-7e20-40bc-9ad4-847001940e19',
      E_SalesOrderStatusID: '12&&_9efa-1ea9-4faf-88ed-a48e65b46643',
      BehaviorName: 1,
      DI_COPY: 123,
    });
  });
});

describe('helperSalesOrderId', () => {
  it('reads data.result, or a top-level result', () => {
    expect(helperSalesOrderId({ msgCode: 'GENERAL_SUCCESS', data: { result: '456&&_y' } })).toBe('456&&_y');
    expect(helperSalesOrderId({ result: '457&&_y' })).toBe('457&&_y');
  });

  it('fails without a sales order id', () => {
    expect(() => helperSalesOrderId({ msgCode: 'GENERAL_SUCCESS', data: {} })).toThrow(
      'Checkout did not return a sales order ID.',
    );
  });
});

describe('saveDeliveryBody', () => {
  const address: DeliveryAddress = {
    id: 'a1',
    label: 'Home',
    recipientName: '',
    recipientPhone: '+356 7912 3456',
    addressLine1: '12 Triq il-Kbira',
    addressLine2: '',
    city: 'Sliema',
    postalCode: '',
    notes: '',
    latitude: null,
    longitude: null,
    isDefault: true,
  };

  it("sends empty fields as null, except the name and notes as ''", () => {
    expect(saveDeliveryBody('456&&_y', '1&&_o', 'D5Fa+T^', address)).toEqual({
      salesOrderID: '456&&_y',
      outletID: '1&&_o',
      siteHash: 'D5Fa+T^',
      recipientName: '',
      recipientPhone: '+356 7912 3456',
      addressLine1: '12 Triq il-Kbira',
      addressLine2: null,
      city: 'Sliema',
      postalCode: null,
      latitude: null,
      longitude: null,
      deliveryFee: 0,
      deliveryNotes: '',
    });
  });

  it('sends the notes as deliveryNotes and keeps coordinates', () => {
    const body = saveDeliveryBody('4', '1', 'h', { ...address, notes: 'Ring twice', latitude: 35.9, longitude: 14.5 });
    expect(body).toMatchObject({ deliveryNotes: 'Ring twice', latitude: 35.9, longitude: 14.5 });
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
