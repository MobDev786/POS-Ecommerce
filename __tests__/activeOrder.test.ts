import { activeOrderCard } from '../src/features/checkout/activeOrder';
import {
  activeOrderDismissed,
  checkoutFailed,
  checkoutFinished,
  checkoutReducer,
  checkoutStarted,
  hubEventReceived,
  orderPlaced,
  phaseChanged,
} from '../src/features/checkout/checkoutSlice';

const HASH = 'h';
const started = checkoutReducer(
  undefined,
  checkoutStarted({
    merchantId: 'm' as never,
    merchantName: 'Antalya Kebab Luqa',
    lines: [],
    address: null,
    orders: [{ siteHash: HASH, outletId: 1 }],
  }),
);
const placed = checkoutReducer(
  checkoutReducer(
    started,
    orderPlaced({ siteHash: HASH, salesOrderID: '237&&_x', orderId: 237, receiptCode: '237', outletEnc: '1&&_o', total: 8.22 }),
  ),
  phaseChanged('waiting'),
);

describe('activeOrderCard', () => {
  it('shows nothing without an order', () => {
    expect(activeOrderCard(checkoutReducer(undefined, { type: 'noop' }))).toBeNull();
  });

  it('shows the order being sent, then waiting for the restaurant, without a dismiss', () => {
    expect(activeOrderCard(started)).toMatchObject({ state: 'waiting', title: 'Sending your order', subtitle: 'Antalya Kebab Luqa', dismissible: false });
    expect(activeOrderCard(placed)).toMatchObject({
      state: 'waiting',
      title: 'Waiting for the restaurant',
      subtitle: 'Antalya Kebab Luqa · Order #237',
      dismissible: false,
    });
  });

  it('keeps the accepted order after checkout finishes, until dismissed', () => {
    const accepted = checkoutReducer(
      checkoutReducer(placed, hubEventReceived({ orderId: 237, statusId: 6, siteHash: HASH })),
      checkoutFinished('completed'),
    );
    expect(accepted.phase).toBe('idle');
    expect(activeOrderCard(accepted)).toMatchObject({
      state: 'accepted',
      title: 'Order accepted',
      subtitle: 'Antalya Kebab Luqa · Order #237',
      dismissible: true,
    });
    expect(activeOrderCard(checkoutReducer(accepted, activeOrderDismissed()))).toBeNull();
  });

  it('shows a rejected order until dismissed', () => {
    const rejected = checkoutReducer(placed, checkoutFinished('rejected'));
    expect(activeOrderCard(rejected)).toMatchObject({
      state: 'rejected',
      title: "Order couldn't be accepted",
      subtitle: 'Antalya Kebab Luqa · Nothing was charged',
      dismissible: true,
    });
  });

  it('shows a failed order so it can be retried', () => {
    expect(activeOrderCard(checkoutReducer(placed, checkoutFailed('Network')))).toMatchObject({
      state: 'failed',
      dismissible: false,
    });
  });

  it('never dismisses an order still in progress', () => {
    expect(checkoutReducer(placed, activeOrderDismissed())).toEqual(placed);
  });
});
