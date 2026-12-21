import { useCallback, useEffect, useRef, useState } from 'react';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { toastBus } from '../../components/ui/toastBus';
import type { RootStackParamList } from '../../navigation/types';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { ADDRESS_ERROR_TEXT } from '../addresses/addressRules';
import { deliveryOrderStop, shownOrderError, withAccountContact, type OrderError } from './deliveryGate';
import { useAddressBook } from '../addresses/addressBook';
import { isSessionExpired, selectSession, signedOut } from '../auth/authSlice';
import { linePricesUpdated, selectBasketStores, storeLinesRemoved } from '../basket/basketSlice';
import { CHECKOUT } from '../ordersInProgress/copy';
import { useOrdersInProgress } from '../ordersInProgress/OrderRunnerProvider';
import { shouldResumeAfterSignIn } from '../promotions/orderGate';
import type { BasketPromotions } from '../promotions/useBasketPromotions';
import {
  useMenuCheckMutation,
  usePlaceSaleMutation,
  useSaveDeliveryMutation,
  useValidatePromotionsMutation,
} from './api/checkoutApi';
import { failureMessage, placeStoreOrders } from './placeStoreOrders';
import { runPreOrderChecks } from './preOrderChecks';
import { t } from '../../i18n/setup';

type Navigation = NativeStackNavigationProp<RootStackParamList>;

/**
 * Place order for a delivery basket, as the web does it: signed in, a valid
 * address, a fresh check of every store's menu and one promotion validation,
 * then one sale per store. Each placed store order leaves the basket at once
 * and waits for its restaurant in the background (the order runner), so the
 * customer can keep shopping, and even order again, meanwhile.
 */
export function usePlaceDeliveryOrder(promotions: BasketPromotions) {
  const navigation = useNavigation<Navigation>();
  const dispatch = useAppDispatch();
  const isFocused = useIsFocused();
  const session = useAppSelector(selectSession);
  const stores = useAppSelector(selectBasketStores);
  const { defaultAddress } = useAddressBook();
  const { runner } = useOrdersInProgress();
  const [menuCheck] = useMenuCheckMutation();
  const [validatePromotions] = useValidatePromotionsMutation();
  const [placeSale] = usePlaceSaleMutation();
  const [saveDelivery] = useSaveDeliveryMutation();

  const [error, setError] = useState<OrderError | null>(null);
  const [isPlacing, setIsPlacing] = useState(false);
  const placing = useRef(false);
  const awaitingSignIn = useRef(false);

  const placeOrder = useCallback(async () => {
    // One Place order at a time, and never without the discounts the backend expects.
    if (placing.current || stores.length === 0 || promotions.status !== 'ready') {
      return;
    }
    setError(null);

    // The address first (a guest can add one), signing in last. An expired
    // token is refused by the server, so it counts as signed out.
    const expired = isSessionExpired(session, Date.now());
    const stop = deliveryOrderStop({
      address: defaultAddress,
      signedIn: Boolean(session) && !expired,
    });
    if (stop?.kind === 'add-address') {
      setError({ message: t('checkout.addAddressFirst'), about: 'address' });
      navigation.navigate('AddressForm', {});
      return;
    }
    if (stop?.kind === 'fix-address') {
      setError({ message: ADDRESS_ERROR_TEXT[stop.error], about: 'address' });
      navigation.navigate('AddressForm', { id: defaultAddress?.id });
      return;
    }
    if (stop?.kind === 'sign-in') {
      if (expired) {
        dispatch(signedOut());
      }
      awaitingSignIn.current = true;
      navigation.navigate('SignIn');
      return;
    }
    if (!defaultAddress) {
      return;
    }
    // An address added as a guest has no name or phone: the account's go with the order.
    const address = withAccountContact(defaultAddress, session?.user ?? null);

    placing.current = true;
    setIsPlacing(true);
    // Listening before anything is sent, so a fast answer isn't missed.
    runner.beginPlacing();
    try {
      const checks = await runPreOrderChecks({
        stores,
        isTable: false,
        now: new Date(),
        discounts: promotions.byLine,
        menuCheck: request => menuCheck(request).unwrap(),
        validate: request => validatePromotions(request).unwrap(),
        onPricesChanged: prices => dispatch(linePricesUpdated({ prices })),
      });
      if (!checks.ok) {
        setError({ message: checks.message, about: 'order' });
        return;
      }

      const result = await placeStoreOrders({
        stores,
        discounts: promotions.byLine,
        address,
        placeSale: store =>
          placeSale({
            siteHash: store.siteHash ?? '',
            outletId: store.outletId,
            lines: store.lines,
            discounts: promotions.byLine,
          }).unwrap(),
        saveDelivery: (store, sale) =>
          saveDelivery({
            salesOrderID: sale.salesOrderID,
            outletEnc: sale.outletEnc,
            siteHash: store.siteHash ?? '',
            address,
          }).unwrap(),
        addOrder: runner.addOrder,
        removeStore: merchantId => dispatch(storeLinesRemoved({ merchantId })),
      });

      if (result.failed.length > 0) {
        setError({ message: failureMessage(result.failed, result.placed.length), about: 'order' });
      }
      if (result.placed.length > 0) {
        const keys = result.placed.map(order => order.key);
        toastBus.show({
          key: `checkout:${keys.join('-')}:placed`,
          type: 'info',
          title: CHECKOUT.placedTitle,
          message: CHECKOUT.placedMessage,
        });
        if (result.deliveryWarning) {
          toastBus.show({
            key: `checkout:${keys.join('-')}:delivery`,
            type: 'error',
            title: t('checkout.deliveryDetails'),
            message: result.deliveryWarning,
          });
        }
        navigation.navigate('WaitingForRestaurant', { keys });
      }
    } finally {
      runner.endPlacing();
      placing.current = false;
      setIsPlacing(false);
    }
  }, [
    stores,
    promotions,
    session,
    defaultAddress,
    runner,
    menuCheck,
    validatePromotions,
    placeSale,
    saveDelivery,
    dispatch,
    navigation,
  ]);

  // Back from sign-in with a session: carry on with the order, once the
  // promotions have loaded again (signing in resets the cache).
  useEffect(() => {
    if (
      shouldResumeAfterSignIn({
        awaiting: awaitingSignIn.current,
        isFocused,
        hasSession: Boolean(session),
        status: promotions.status,
      })
    ) {
      awaitingSignIn.current = false;
      placeOrder();
    }
  }, [isFocused, session, promotions.status, placeOrder]);

  return { placeOrder, isPlacing, error: shownOrderError(error, defaultAddress) };
}
