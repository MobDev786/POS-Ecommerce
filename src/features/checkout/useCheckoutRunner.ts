import { useEffect, useRef, useState } from 'react';

import { navigationRef } from '../../navigation/navigationRef';
import { orderHub } from '../../services/orderHub';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { basketCleared, selectBasket } from '../basket/basketSlice';
import {
  useAddPaymentMutation,
  usePlaceSaleMutation,
  usePostStatusMutation,
  useSaveDeliveryMutation,
} from './api/checkoutApi';
import {
  checkoutFailed,
  checkoutFinished,
  deliverySaved,
  hubEventReceived,
  orderPlaced,
  paymentDone,
  phaseChanged,
  selectCheckout,
  statusDone,
  type CheckoutPhase,
  type CheckoutState,
  type StoreOrder,
} from './checkoutSlice';
import { nextStep } from './checkoutSteps';
import { STATUS_ACCEPTED, STATUS_REJECTED } from './hubEvents';
import { statusPromotions } from '../promotions/promotionEngine';

const FAILED = 'Something went wrong with your order. Please try again.';
const NO_ADDRESS = 'Delivery details could not be saved.';

const orderRef = (order: StoreOrder) => ({
  salesOrderID: order.salesOrderID ?? '',
  outletEnc: order.outletEnc ?? '',
  total: order.total,
});

/**
 * Walks a delivery order through the web's steps, one at a time, from the
 * persisted checkout state: so an order placed before the app was closed
 * carries on when it opens again. Mounted once, for the whole app.
 */
export function useCheckoutRunner(isNavigationReady: boolean) {
  const dispatch = useAppDispatch();
  const checkout = useAppSelector(selectCheckout);
  const basket = useAppSelector(selectBasket);
  const [placeSale] = usePlaceSaleMutation();
  const [saveDelivery] = useSaveDeliveryMutation();
  const [addPayment] = useAddPaymentMutation();
  const [postStatus] = usePostStatusMutation();

  const busy = useRef(false);
  // Bumped after each step, so the next one runs even if the state it read
  // changed while the step was in flight.
  const [stepsRun, setStepsRun] = useState(0);
  const merchantName = useRef(basket.merchantName ?? '');
  merchantName.current = basket.merchantName ?? merchantName.current;

  useEffect(() => orderHub.subscribe(event => dispatch(hubEventReceived(event))), [dispatch]);

  useEffect(() => {
    if (!isNavigationReady || busy.current || checkout.phase === 'failed') {
      return;
    }
    if (checkout.phase === 'idle') {
      orderHub.disconnect();
      return;
    }

    const setPhase = (phase: CheckoutPhase) => {
      if (checkout.phase !== phase) {
        dispatch(phaseChanged(phase));
      }
    };

    const run = async (state: CheckoutState): Promise<boolean> => {
      const step = nextStep(state);
      if (__DEV__) {
        console.info(`[checkout] step: ${step}`, state.orders.map(o => `${o.orderId ?? '-'}@${o.siteHash}`).join(', '));
      }
      switch (step) {
        case 'place':
          // Connected before anything is placed, so no answer is missed.
          await orderHub.connect();
          for (const order of state.orders.filter(candidate => !candidate.salesOrderID)) {
            const placed = await placeSale({
              siteHash: order.siteHash,
              outletId: order.outletId,
              lines: state.lines,
              discounts: state.promotions ?? {},
            }).unwrap();
            dispatch(orderPlaced({ siteHash: order.siteHash, ...placed }));
          }
          return true;

        case 'delivery':
          for (const order of state.orders.filter(candidate => !candidate.deliveryDone)) {
            const saved = state.address
              ? await saveDelivery({
                  salesOrderID: order.salesOrderID ?? '',
                  outletEnc: order.outletEnc ?? '',
                  siteHash: order.siteHash,
                  address: state.address,
                }).unwrap()
              : { saved: false, message: NO_ADDRESS };
            dispatch(deliverySaved({ siteHash: order.siteHash, warning: saved.saved ? undefined : saved.message }));
          }
          return true;

        case 'wait':
          setPhase('waiting');
          await orderHub.connect();
          state.orders.forEach(order =>
            order.orderId ? orderHub.watch({ orderId: order.orderId, siteHash: order.siteHash }) : undefined,
          );
          // Nothing more until the restaurant answers and the state changes.
          return false;

        case 'pay':
          setPhase('completing');
          for (const order of state.orders.filter(candidate => !candidate.paymentDone)) {
            await addPayment({ siteHash: order.siteHash, salesOrderID: order.salesOrderID ?? '', total: order.total }).unwrap();
            // Saved before the status call: a restart never pays twice.
            dispatch(paymentDone({ siteHash: order.siteHash }));
          }
          return true;

        case 'status':
          setPhase('completing');
          for (const order of state.orders.filter(candidate => !candidate.statusDone)) {
            await postStatus({ siteHash: order.siteHash, order: orderRef(order), statusId: STATUS_ACCEPTED, promotions: statusPromotions(state.promotions ?? {}) }).unwrap();
            dispatch(statusDone({ siteHash: order.siteHash }));
          }
          return true;

        case 'cancel':
          setPhase('cancelling');
          for (const order of state.orders.filter(
            candidate => candidate.statusId === STATUS_REJECTED && !candidate.statusDone,
          )) {
            await postStatus({ siteHash: order.siteHash, order: orderRef(order), statusId: STATUS_REJECTED, promotions: statusPromotions(state.promotions ?? {}) }).unwrap();
            dispatch(statusDone({ siteHash: order.siteHash }));
          }
          return true;

        case 'done':
          orderHub.disconnect();
          if (state.rejected) {
            // The basket stays, so the order can be changed and tried again.
            dispatch(checkoutFinished('rejected'));
            navigationRef.navigate('WaitingForRestaurant');
          } else {
            const receiptCode = state.orders[0]?.receiptCode ?? '';
            dispatch(basketCleared());
            dispatch(checkoutFinished('completed'));
            navigationRef.reset({
              index: 1,
              routes: [
                { name: 'Main', params: { screen: 'HomeTab' } },
                { name: 'OrderCompleted', params: { merchantName: merchantName.current, receiptCode } },
              ],
            });
          }
          return false;
      }
    };

    busy.current = true;
    run(checkout)
      .then(again => {
        busy.current = false;
        if (again) {
          setStepsRun(count => count + 1);
        }
      })
      .catch(error => {
        busy.current = false;
        dispatch(checkoutFailed((error as { message?: string })?.message || FAILED));
      });
  }, [checkout, isNavigationReady, stepsRun, dispatch, placeSale, saveDelivery, addPayment, postStatus]);
}
