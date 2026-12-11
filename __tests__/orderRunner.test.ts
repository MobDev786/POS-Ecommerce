import { combineReducers, configureStore } from '@reduxjs/toolkit';

import {
  basketReducer,
  lineAdded,
  lineQuantityChanged,
  type BasketState,
} from '../src/features/basket/basketSlice';
import type { HubEvent } from '../src/features/checkout/hubEvents';
import { createOrderRunner, type NewOrder, type RunnerDeps } from '../src/features/ordersInProgress/orderRunner';
import { ordersInProgressReducer } from '../src/features/ordersInProgress/ordersInProgressSlice';
import { orderKey, type OrderInProgress } from '../src/features/ordersInProgress/orderRules';
import type { MerchantId, ProductId } from '../src/types';

const NOW = 1_800_000_000_000;
const flush = () => new Promise<void>(resolve => setTimeout(resolve, 0));

const newOrder = (orderId: number, overrides: Partial<NewOrder> = {}): NewOrder => ({
  siteHash: 'hash A',
  merchantId: '4.351.1' as MerchantId,
  storeName: 'Antalya Kebab',
  salesOrderID: `${orderId}&&_abc`,
  orderId,
  receiptCode: `R-${orderId}`,
  outletEnc: '1&&_x',
  items: [],
  subtotal: 18,
  tax: 2.75,
  discount: 1.5,
  deliveryFee: 0,
  total: 16.5,
  promoCodeIDs: ['3&&_p'],
  savings: 1.5,
  address: 'Main St 1',
  phone: '+356 7900 0000',
  ...overrides,
});

function setup(seed: OrderInProgress[] = []) {
  const store = configureStore({
    reducer: combineReducers({ basket: basketReducer, ordersInProgress: ordersInProgressReducer }),
    preloadedState: { ordersInProgress: { orders: seed } },
  });
  let listener: ((event: HubEvent) => void) | null = null;
  let reconnected: (() => void) | null = null;
  let closed: (() => void) | null = null;
  const hub = {
    connect: jest.fn(async () => undefined),
    disconnect: jest.fn(),
    subscribe: jest.fn((cb: (event: HubEvent) => void) => {
      listener = cb;
      return () => {
        listener = null;
      };
    }),
    onReconnected: jest.fn((cb: () => void) => {
      reconnected = cb;
      return () => {
        reconnected = null;
      };
    }),
    onClosed: jest.fn((cb: () => void) => {
      closed = cb;
      return () => {
        closed = null;
      };
    }),
    watch: jest.fn(),
  };
  const deps = {
    getOrders: () => store.getState().ordersInProgress.orders,
    dispatch: store.dispatch,
    pay: jest.fn(async (_order: OrderInProgress) => undefined),
    postStatus: jest.fn(async (_order: OrderInProgress, _statusId: number) => undefined),
    salesLogs: jest.fn(async () => [] as { orderId: number; siteHash: string; statusId: number }[]),
    isSignedIn: () => true,
    hub,
    toast: jest.fn(),
    now: () => NOW,
  } satisfies RunnerDeps;
  const runner = createOrderRunner(deps);
  const fire = (event: HubEvent) => listener?.(event);
  return { store, deps, hub, runner, fire, reconnect: () => reconnected?.(), close: () => closed?.() };
}

const orderOf = (store: { getState(): { ordersInProgress: { orders: OrderInProgress[] } } }, orderId: number) =>
  store.getState().ordersInProgress.orders.find(order => order.orderId === orderId);

describe('the order runner', () => {
  it('quietly lets go of an order the restaurant has not answered in 15 minutes', async () => {
    const { store, deps, hub, runner } = setup();
    runner.start();
    runner.addOrder(newOrder(57));
    await flush();
    expect(hub.connect).toHaveBeenCalled();
    const toasts = deps.toast.mock.calls.length;

    deps.now = () => NOW + 14 * 60 * 1000;
    runner.expire();
    expect(orderOf(store, 57)).toBeDefined();

    deps.now = () => NOW + 15 * 60 * 1000;
    runner.expire();
    expect(store.getState().ordersInProgress.orders).toEqual([]);
    // Nothing left to answer: stop listening. No toast, nothing posted.
    expect(hub.disconnect).toHaveBeenCalled();
    expect(deps.toast.mock.calls.length).toBe(toasts);
    expect(deps.postStatus).not.toHaveBeenCalled();
    expect(deps.pay).not.toHaveBeenCalled();
  });

  it('lets go of an expired order when the app comes back to the foreground', async () => {
    const { store, deps, runner } = setup();
    runner.start();
    runner.addOrder(newOrder(57));
    await flush();
    deps.now = () => NOW + 20 * 60 * 1000;
    runner.resume();
    expect(store.getState().ordersInProgress.orders).toEqual([]);
  });

  it('scenario 1: confirmed after accept, paid once, basket B untouched', async () => {
    const { store, deps, runner, fire } = setup();
    runner.start();
    runner.addOrder(newOrder(57));
    // Basket B, filled while order A waits.
    store.dispatch(
      lineAdded({
        merchantId: '4.348.7' as MerchantId,
        merchantName: 'B',
        merchantImageUrl: '',
        siteHash: 'hashB',
        line: { productId: '4.348.7|3' as ProductId, name: 'Pizza', imageUrl: '', unitPrice: 900, quantity: 1 },
      }),
    );
    store.dispatch(lineQuantityChanged({ productId: '4.348.7|3' as ProductId, quantity: 3 }));
    const basketBefore: BasketState = store.getState().basket;

    fire({ orderId: 57, statusId: 6, siteHash: 'hash+A' });
    await flush();

    expect(orderOf(store, 57)).toMatchObject({ status: 'confirmed', paymentDone: true, statusDone: true });
    expect(deps.pay).toHaveBeenCalledTimes(1);
    expect(deps.pay.mock.calls[0][0]).toMatchObject({ siteHash: 'hash+A', total: 16.5, salesOrderID: '57&&_abc' });
    expect(deps.postStatus).toHaveBeenCalledTimes(1);
    expect(deps.postStatus.mock.calls[0][1]).toBe(6);
    expect(store.getState().basket).toBe(basketBefore);
    expect(deps.toast).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Order #R-57 confirmed', message: 'Antalya Kebab accepted your order and is preparing it.' }),
    );
  });

  it('scenario 4: rejected posts status, never pays', async () => {
    const { store, deps, runner, fire } = setup();
    runner.start();
    runner.addOrder(newOrder(57));
    fire({ orderId: 57, statusId: 11, siteHash: 'hash+A' });
    await flush();

    expect(orderOf(store, 57)).toMatchObject({ status: 'rejected', statusDone: true, paymentDone: false });
    expect(deps.pay).not.toHaveBeenCalled();
    expect(deps.postStatus).toHaveBeenCalledTimes(1);
    expect(deps.postStatus.mock.calls[0][1]).toBe(11);
  });

  it('scenario 5: restart after payment posts status only', async () => {
    const { runner } = setup();
    void runner;
    const paid = {
      ...newOrder(57),
      key: orderKey('hash+A', 57),
      siteHash: 'hash+A',
      status: 'finalizing',
      statusId: 6,
      paymentDone: true,
      statusDone: false,
      error: '',
      createdAt: NOW - 3 * 24 * 3600 * 1000,
      updatedAt: NOW - 3 * 24 * 3600 * 1000,
    } as OrderInProgress;
    const restarted = setup([paid]);
    restarted.runner.start();
    await flush();

    expect(restarted.deps.pay).not.toHaveBeenCalled();
    expect(restarted.deps.postStatus).toHaveBeenCalledTimes(1);
    expect(orderOf(restarted.store, 57)).toMatchObject({ status: 'confirmed', statusDone: true });
  });

  it('scenario 6: catch-up marks status 13 rejected', async () => {
    const { store, deps, runner } = setup();
    runner.start();
    runner.addOrder(newOrder(57));
    deps.salesLogs.mockResolvedValueOnce([{ orderId: 57, siteHash: 'hash+A', statusId: 13 }]);
    await runner.catchUp();

    expect(orderOf(store, 57)).toMatchObject({ status: 'rejected', statusId: 11, statusDone: true });
    expect(deps.pay).not.toHaveBeenCalled();
    expect(deps.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Order #R-57 not accepted' }));
  });

  it('catches up after a reconnect', async () => {
    const { deps, runner, reconnect } = setup();
    runner.start();
    runner.addOrder(newOrder(57));
    deps.salesLogs.mockClear();
    reconnect();
    await flush();
    expect(deps.salesLogs).toHaveBeenCalled();
  });

  it('scenario 7: unknown order ignored; duplicate accept posts once', async () => {
    const { store, deps, runner, fire } = setup();
    runner.start();
    runner.addOrder(newOrder(57));
    fire({ orderId: 999, statusId: 6, siteHash: 'hash+A' });
    fire({ orderId: 57, statusId: 6, siteHash: 'someone-else' });
    await flush();
    expect(deps.pay).not.toHaveBeenCalled();

    fire({ orderId: 57, statusId: 6, siteHash: 'hash+A' });
    fire({ orderId: 57, statusId: 6, siteHash: 'hash+A' });
    await flush();
    fire({ orderId: 57, statusId: 6, siteHash: 'hash+A' });
    await flush();

    expect(deps.pay).toHaveBeenCalledTimes(1);
    expect(deps.postStatus).toHaveBeenCalledTimes(1);
    expect(orderOf(store, 57)?.status).toBe('confirmed');
  });

  it('scenario 8: early accept applied on addOrder', async () => {
    const { store, deps, runner, fire } = setup();
    runner.start();
    runner.beginPlacing();
    fire({ orderId: 57, statusId: 6, siteHash: 'hash+A' });
    runner.addOrder(newOrder(57));
    runner.endPlacing();
    await flush();

    expect(orderOf(store, 57)?.status).toBe('confirmed');
    expect(deps.pay).toHaveBeenCalledTimes(1);
  });

  it('an early event is not kept when nothing is being placed', async () => {
    const { store, deps, runner, fire } = setup();
    runner.start();
    fire({ orderId: 57, statusId: 6, siteHash: 'hash+A' });
    runner.addOrder(newOrder(57));
    await flush();
    expect(orderOf(store, 57)?.status).toBe('pending');
    expect(deps.pay).not.toHaveBeenCalled();
  });

  it('a payment failure needs attention, and retry finishes it', async () => {
    const { store, deps, runner, fire } = setup();
    runner.start();
    runner.addOrder(newOrder(57));
    deps.pay.mockRejectedValueOnce(new Error('Card declined'));
    fire({ orderId: 57, statusId: 6, siteHash: 'hash+A' });
    await flush();

    expect(orderOf(store, 57)).toMatchObject({ status: 'attention', error: 'Card declined', paymentDone: false });
    expect(deps.toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Order #R-57 needs attention' }));

    runner.retry(orderKey('hash+A', 57));
    await flush();
    expect(orderOf(store, 57)).toMatchObject({ status: 'confirmed', paymentDone: true });
    expect(deps.pay).toHaveBeenCalledTimes(2);
    expect(deps.postStatus).toHaveBeenCalledTimes(1);
  });

  it('reconnects when the hub gives up after a long drop', async () => {
    const { hub, runner, close } = setup();
    runner.start();
    runner.addOrder(newOrder(57));
    await flush();
    expect(hub.connect).toHaveBeenCalledTimes(1);

    close();
    await flush();
    expect(hub.connect).toHaveBeenCalledTimes(2);
  });

  it('tries a failed connect again when the app comes back to the foreground', async () => {
    const { hub, runner } = setup();
    hub.connect.mockRejectedValueOnce(new Error('Offline'));
    runner.start();
    runner.addOrder(newOrder(57));
    await flush();

    runner.resume();
    await flush();
    expect(hub.connect).toHaveBeenCalledTimes(2);
  });

  it('a stray status after the accept does not stop retry paying', async () => {
    const { store, deps, runner, fire } = setup();
    runner.start();
    runner.addOrder(newOrder(57));
    deps.pay.mockRejectedValueOnce(new Error('Card declined'));
    fire({ orderId: 57, statusId: 6, siteHash: 'hash+A' });
    await flush();
    fire({ orderId: 57, statusId: 14, siteHash: 'hash+A' });

    runner.retry(orderKey('hash+A', 57));
    await flush();
    expect(deps.pay).toHaveBeenCalledTimes(2);
    expect(deps.postStatus).toHaveBeenCalledWith(expect.anything(), 6);
    expect(orderOf(store, 57)?.status).toBe('confirmed');
  });

  it('a status failure after paying never pays again on retry', async () => {
    const { store, deps, runner, fire } = setup();
    runner.start();
    runner.addOrder(newOrder(57));
    deps.postStatus.mockRejectedValueOnce(new Error('Offline'));
    fire({ orderId: 57, statusId: 6, siteHash: 'hash+A' });
    await flush();
    expect(orderOf(store, 57)).toMatchObject({ status: 'attention', paymentDone: true });

    runner.retry(orderKey('hash+A', 57));
    await flush();
    expect(deps.pay).toHaveBeenCalledTimes(1);
    expect(orderOf(store, 57)?.status).toBe('confirmed');
  });

  it('connects while orders are open or being placed, and lets go after', async () => {
    const { hub, runner, fire } = setup();
    runner.start();
    expect(hub.connect).not.toHaveBeenCalled();
    runner.beginPlacing();
    expect(hub.connect).toHaveBeenCalledTimes(1);
    runner.addOrder(newOrder(57));
    runner.endPlacing();
    await flush();
    expect(hub.disconnect).not.toHaveBeenCalled();

    fire({ orderId: 57, statusId: 6, siteHash: 'hash+A' });
    await flush();
    runner.sync();
    expect(hub.disconnect).toHaveBeenCalled();
  });
});
