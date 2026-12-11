import type { BasketLine, BasketStore } from '../src/features/basket/basketSlice';
import { lineKey } from '../src/features/basket/recipeLines';
import type { PlacedSale } from '../src/features/checkout/api/checkoutApi';
import { failureMessage, placeStoreOrders } from '../src/features/checkout/placeStoreOrders';
import type { NewOrder } from '../src/features/ordersInProgress/orderRunner';
import type { OrderInProgress } from '../src/features/ordersInProgress/orderRules';
import type { DeliveryAddress } from '../src/features/addresses/addressRules';
import type { MerchantId, ProductId } from '../src/types';

const address = {
  addressLine1: 'Main St 1',
  addressLine2: 'Flat 2',
  city: 'Valletta',
  recipientName: 'Sam',
  recipientPhone: '+356 7900 0000',
} as DeliveryAddress;

const store = (id: string, siteHash: string, name: string, lines: BasketLine[]): BasketStore => ({
  merchantId: id as MerchantId,
  merchantName: name,
  siteHash,
  outletId: Number(id.split('.')[2]),
  lines,
});

const line = (merchantId: string, product: string, unitPrice: number, quantity: number): BasketLine => ({
  productId: `${merchantId}|${product}` as ProductId,
  name: `Item ${product}`,
  imageUrl: '',
  unitPrice,
  quantity,
  merchantId: merchantId as MerchantId,
});

const A = store('4.351.1', 'hashA', 'Antalya Kebab', [line('4.351.1', '31', 900, 2)]);
const B = store('4.348.7', 'hash+B', 'Pizza Place', [line('4.348.7', '9', 500, 1)]);

const sale = (orderId: number, total: number): PlacedSale => ({
  salesOrderID: `${orderId}&&_abc`,
  orderId,
  receiptCode: `R-${orderId}`,
  outletEnc: `${orderId}&&_o`,
  total,
  subtotal: total,
  tax: 1,
  discount: 0,
});

function deps(stores: BasketStore[], placeSale = jest.fn(async (s: BasketStore) => sale(s.outletId * 10, 5))) {
  const added: NewOrder[] = [];
  return {
    stores,
    discounts: {},
    address,
    placeSale,
    saveDelivery: jest.fn(async () => ({ saved: true })),
    addOrder: jest.fn((order: NewOrder) => {
      added.push(order);
      return { ...order, key: `${order.siteHash}:${order.orderId}` } as OrderInProgress;
    }),
    removeStore: jest.fn(),
    added,
  };
}

describe('placeStoreOrders', () => {
  it('scenario 2: two stores make two sales and empty the basket', async () => {
    const d = deps([A, B]);
    const result = await placeStoreOrders(d);

    expect(d.placeSale.mock.calls.map(([s]) => s.siteHash)).toEqual(['hashA', 'hash+B']);
    expect(d.removeStore.mock.calls.map(([id]) => id)).toEqual(['4.351.1', '4.348.7']);
    expect(result.placed).toHaveLength(2);
    expect(result.failed).toEqual([]);
    expect(d.saveDelivery).toHaveBeenCalledTimes(2);
  });

  it('saves a snapshot of the store order, as the web does', async () => {
    const discounts = { [lineKey(A.lines[0])]: { id: '3&&_p', name: 'Deal', amount: 300, percentage: 10, names: ['Deal'] } };
    const d = { ...deps([A]), discounts };
    await placeStoreOrders(d);

    expect(d.added[0]).toMatchObject({
      siteHash: 'hashA',
      merchantId: '4.351.1',
      storeName: 'Antalya Kebab',
      salesOrderID: '10&&_abc',
      orderId: 10,
      receiptCode: 'R-10',
      outletEnc: '10&&_o',
      total: 5,
      deliveryFee: 0,
      promoCodeIDs: ['3&&_p'],
      address: 'Main St 1, Flat 2, Valletta',
      phone: '+356 7900 0000',
    });
    expect(d.added[0].items).toEqual([
      { key: lineKey(A.lines[0]), name: 'Item 31', qty: 2, unitPrice: 900, amount: 1500, line: A.lines[0] },
    ]);
  });

  it('scenario 3: a failed store keeps its lines and is named; retry places only it', async () => {
    const placeSale = jest.fn(async (s: BasketStore) => {
      if (s.siteHash === 'hash+B') {
        throw new Error('PostMainSale failed');
      }
      return sale(10, 5);
    });
    const d = deps([A, B], placeSale);
    const result = await placeStoreOrders(d);

    expect(result.placed).toHaveLength(1);
    expect(result.failed.map(s => s.merchantId)).toEqual(['4.348.7']);
    expect(d.removeStore).toHaveBeenCalledTimes(1);
    expect(d.removeStore).toHaveBeenCalledWith('4.351.1');
    expect(failureMessage(result.failed, result.placed.length)).toBe(
      'Some of your orders were placed, but others failed: Pizza Place. Nothing has been charged for those. Tap retry to place the remaining ones.',
    );

    // Retry: the basket now holds only store B.
    placeSale.mockImplementation(async () => sale(70, 5));
    const retry = deps(result.failed, placeSale);
    placeSale.mockClear();
    const again = await placeStoreOrders(retry);
    expect(placeSale).toHaveBeenCalledTimes(1);
    expect(placeSale.mock.calls[0][0].siteHash).toBe('hash+B');
    expect(again.placed).toHaveLength(1);
  });

  it('a SaveDelivery failure is a warning, the order stands', async () => {
    const d = deps([A]);
    d.saveDelivery.mockResolvedValueOnce({ saved: false, message: 'Delivery details could not be saved.' } as never);
    const result = await placeStoreOrders(d);
    expect(result.placed).toHaveLength(1);
    expect(result.deliveryWarning).toBe('Delivery details could not be saved.');
    expect(d.removeStore).toHaveBeenCalledWith('4.351.1');
  });

  it('a store without a siteHash fails without a sale', async () => {
    const d = deps([{ ...A, siteHash: undefined }]);
    const result = await placeStoreOrders(d);
    expect(d.placeSale).not.toHaveBeenCalled();
    expect(result.failed).toHaveLength(1);
  });
});

describe('failureMessage', () => {
  it('names a store without a name by its place among the failed', () => {
    expect(failureMessage([{ ...A, merchantName: '' }, B], 1)).toContain('failed: Store 1, Pizza Place.');
  });

  it('is the generic error when nothing was placed', () => {
    expect(failureMessage([A], 0)).toBe('Something went wrong. Please try again.');
  });
});
