/**
 * A few orders as GetSalesLogs sends them (data.tracks), taken from a real
 * response. The mock transport serves these, and the tests read them.
 */

const item = (over: Record<string, unknown>) => ({
  salesOrderItemID: '1&&_x',
  hasTracking: false,
  orderTrackingID: null,
  name: 'Item',
  note: '',
  quantity: 1,
  unitPrice: 1,
  baseprice: 1,
  discount: 0.0,
  promotionName: null,
  totalPrice: 1,
  ...over,
});

export const track = (over: Record<string, unknown>) => ({
  siteHash: 'D5FaTazsmwM^',
  salesOrderID: '1&&_x',
  receiptNo: 1,
  receiptCode: '1',
  outletID: 1,
  sellDate: '2026-10-01T10:00:00',
  salesOrderStatusID: 11,
  statusName: '',
  accountCreditApplied: 0,
  deliveryFee: 0,
  addressLine1: '',
  addressLine2: '',
  city: '',
  saleAttributes: [],
  saleTrack: [],
  ...over,
});

export const ORDER_279 = track({
  siteHash: 'ya4qiSVBBQo+KIObs6LsQrYzNtCiwk2N',
  salesOrderID: '279&&_cf14-2a80-40f5-9547-3055e3739881',
  receiptCode: '235',
  sellDate: '2026-11-25T14:41:06',
  salesOrderStatusID: 6,
  deliveryFee: 0.0,
  addressLine1: 'Malta',
  saleTrack: [
    item({
      salesOrderItemID: '384&&_ca21-cd94-4410-86b4-af4cc677615a',
      hasTracking: true,
      orderTrackingID: '304&&_8a4c-cbeb-4611-9e1e-7840593eade1',
      name: 'Quattro Stagioni Pizza',
      unitPrice: 16.45,
      discount: 8.23,
      promotionName: 'Sep Offer',
      totalPrice: 16.45,
    }),
    item({
      salesOrderItemID: '385&&_291c-7950-41fd-8856-48c1dea09d72',
      hasTracking: true,
      orderTrackingID: '303&&_d292-9369-4c9e-83d1-0f43f1bba3c7',
      name: 'Chicken Doner',
      unitPrice: 5.45,
      discount: 2.73,
      promotionName: 'Sep Offer',
      totalPrice: 5.45,
    }),
  ],
});

export const ORDER_268 = track({
  salesOrderID: '268&&_be11-c7c3-45b8-b7fd-d49b4b01bff7',
  receiptCode: '142',
  sellDate: '2026-12-03T15:47:02',
  salesOrderStatusID: 3,
  saleAttributes: ['Table 9908'],
  saleTrack: [item({ name: 'Grilled Sandwich', totalPrice: 237.29 })],
});

export const ORDER_232 = track({
  salesOrderID: '232&&_b776-0e50-42da-8b31-aca8df56477a',
  receiptCode: '128',
  sellDate: '2026-11-05T12:35:02',
  addressLine1: 'Steel town',
  addressLine2: 'Fowler Lines',
  city: 'Karachi',
  saleTrack: [item({ name: 'Cheese Burger', note: 'No ketchup', totalPrice: 338.98 })],
});


export const ORDER_WAITING = track({
  siteHash: 'ya4qiSVBBQo+KIObs6LsQrYzNtCiwk2N',
  salesOrderID: '281&&_mock-waiting',
  receiptCode: '238',
  sellDate: '2026-12-04T09:15:00',
  salesOrderStatusID: 12,
  deliveryFee: 1.99,
  addressLine1: 'Triq il-Kbira',
  city: 'Luqa',
  saleTrack: [item({ salesOrderItemID: '390&&_mock', name: 'Lamb Doner Plate', quantity: 2, totalPrice: 10.9 })],
});

/** One of each: waiting (12), accepted (6), rejected (11), table (3). */
export const SALES_LOGS_SAMPLE = { tracks: [ORDER_WAITING, ORDER_279, ORDER_232, ORDER_268] };
