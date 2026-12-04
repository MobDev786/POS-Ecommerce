import { useCallback, useEffect, useRef, useState } from 'react';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import type { RootStackParamList } from '../../navigation/types';
import { decodeMerchantId } from '../../services/remote/mappers/common';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { ADDRESS_ERROR_TEXT, validateAddress } from '../addresses/addressRules';
import { useAddressBook } from '../addresses/addressBook';
import { selectSession } from '../auth/authSlice';
import { linePricesUpdated, selectBasket } from '../basket/basketSlice';
import { useGetMerchantQuery } from '../merchants/api/merchantsApi';
import { shouldResumeAfterSignIn } from '../promotions/orderGate';
import type { BasketPromotions } from '../promotions/useBasketPromotions';
import { useMenuCheckMutation, useValidatePromotionsMutation } from './api/checkoutApi';
import { checkoutStarted, selectCheckout } from './checkoutSlice';
import { runPreOrderChecks } from './preOrderChecks';

type Navigation = NativeStackNavigationProp<RootStackParamList>;

const NO_STORE = 'This restaurant is not taking orders right now.';

/**
 * Place order for a delivery basket, as the web does it: signed in, a valid
 * address, a fresh menu check and promotion validation — then the order is
 * handed to the checkout runner and the customer waits for the restaurant.
 */
export function usePlaceDeliveryOrder(promotions: BasketPromotions) {
  const navigation = useNavigation<Navigation>();
  const dispatch = useAppDispatch();
  const isFocused = useIsFocused();
  const session = useAppSelector(selectSession);
  const basket = useAppSelector(selectBasket);
  const checkout = useAppSelector(selectCheckout);
  const { defaultAddress } = useAddressBook();
  const { data: merchant } = useGetMerchantQuery(basket.merchantId ?? ('' as never), {
    skip: !basket.merchantId,
  });
  const [menuCheck] = useMenuCheckMutation();
  const [validatePromotions] = useValidatePromotionsMutation();

  const [error, setError] = useState<string | null>(null);
  const [isChecking, setIsChecking] = useState(false);
  const awaitingSignIn = useRef(false);

  const placeOrder = useCallback(async () => {
    // Never without the discounts the backend will expect.
    if (isChecking || basket.lines.length === 0 || !basket.merchantId || promotions.status !== 'ready') {
      return;
    }
    setError(null);

    // One order at a time: an order already in flight is shown instead.
    if (checkout.phase !== 'idle') {
      navigation.navigate('WaitingForRestaurant');
      return;
    }
    if (!session) {
      awaitingSignIn.current = true;
      navigation.navigate('SignIn');
      return;
    }
    if (!defaultAddress) {
      setError('Add a delivery address to place your order.');
      navigation.navigate('AddressForm', {});
      return;
    }
    const address = validateAddress(defaultAddress);
    if (!address.ok) {
      setError(ADDRESS_ERROR_TEXT[address.error]);
      navigation.navigate('AddressForm', { id: defaultAddress.id });
      return;
    }
    if (!merchant?.siteHash) {
      setError(NO_STORE);
      return;
    }

    const outletId = decodeMerchantId(basket.merchantId).outletID;
    setIsChecking(true);
    const checks = await runPreOrderChecks({
      lines: basket.lines,
      merchantId: basket.merchantId,
      isTable: false,
      now: new Date(),
      siteHash: merchant.siteHash,
      outletId,
      discounts: promotions.byLine,
      menuCheck: request => menuCheck(request).unwrap(),
      validate: request => validatePromotions(request).unwrap(),
      onPricesChanged: prices => dispatch(linePricesUpdated({ prices })),
    });
    setIsChecking(false);
    if (!checks.ok) {
      setError(checks.message);
      return;
    }

    dispatch(
      checkoutStarted({
        merchantId: basket.merchantId,
        merchantName: basket.merchantName ?? undefined,
        lines: basket.lines,
        address: defaultAddress,
        orders: [{ siteHash: merchant.siteHash, outletId }],
        promotions: promotions.byLine,
      }),
    );
    navigation.navigate('WaitingForRestaurant');
  }, [
    isChecking,
    basket,
    checkout.phase,
    session,
    defaultAddress,
    merchant,
    promotions,
    menuCheck,
    validatePromotions,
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

  return { placeOrder, isPlacing: isChecking, error };
}
