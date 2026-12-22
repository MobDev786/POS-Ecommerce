import { useCallback, useEffect, useRef, useState } from 'react';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { useAppDispatch, useAppSelector } from '../../store/hooks';
import type { RootStackParamList } from '../../navigation/types';
import { selectSession } from '../auth/authSlice';
import { basketCleared, linePricesUpdated, selectBasketLines } from '../basket/basketSlice';
import { useMenuCheckMutation, useValidatePromotionsMutation } from '../checkout/api/checkoutApi';
import { runPreOrderChecks } from '../checkout/preOrderChecks';
import { useSendTableOrderMutation } from './api/dineInApi';
import type { TableSession } from './dineInSlice';
import { t } from '../../i18n/setup';
import { placeOrderStep, tableNewOrder } from './tableCheckout';
import { useProximityCheck } from './useProximityCheck';
import { shouldResumeAfterSignIn } from '../promotions/orderGate';
import type { BasketPromotions } from '../promotions/useBasketPromotions';
import { useOrdersInProgress } from '../ordersInProgress/OrderRunnerProvider';

type Navigation = NativeStackNavigationProp<RootStackParamList>;

/**
 * Place order for a table basket. Re-checks location when the last fix is
 * stale, sends a guest to sign in and — once they come back signed in —
 * checks the menu and promotions, then places the order without another tap. On success the basket and table
 * session end and the confirmation replaces the basket.
 */
export function usePlaceTableOrder(table: TableSession, promotions: BasketPromotions) {
  const navigation = useNavigation<Navigation>();
  const dispatch = useAppDispatch();
  const isFocused = useIsFocused();
  const session = useAppSelector(selectSession);
  const lines = useAppSelector(selectBasketLines);
  const proximity = useProximityCheck(table.coordinates);
  const [sendTableOrder, { isLoading }] = useSendTableOrderMutation();
  const [menuCheck] = useMenuCheckMutation();
  const [validatePromotions] = useValidatePromotionsMutation();
  const { runner } = useOrdersInProgress();

  const [error, setError] = useState<string | null>(null);
  const [isChecking, setIsChecking] = useState(false);
  const awaitingSignIn = useRef(false);

  /** As on the web: a fresh menu check and validation, then SelfCheckout. */
  const send = useCallback(async () => {
    // Never without the discounts the backend will expect.
    if (promotions.status !== 'ready') {
      return;
    }
    setError(null);
    setIsChecking(true);
    // The table's restaurant is the basket's one store (isTableBasket).
    const store = {
      merchantId: table.merchantId,
      merchantName: table.restaurantName,
      siteHash: table.siteHash,
      outletId: table.outletId,
      lines: lines.map(line => ({ ...line, merchantId: table.merchantId, siteHash: table.siteHash })),
    };
    const checks = await runPreOrderChecks({
      stores: [store],
      isTable: true,
      now: new Date(),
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
    // Listening before it is sent, so a quick answer from the restaurant isn't missed.
    runner.beginPlacing();
    try {
      const result = await sendTableOrder({ table, lines, discounts: promotions.byLine }).unwrap();
      const { reference, total, tableNumber } = result;
      // Kept on the phone to follow the restaurant's answer and show it in My orders.
      const placed = tableNewOrder(table, lines, promotions.byLine, result);
      const order = placed ? runner.addOrder(placed) : null;
      dispatch(basketCleared());
      // The table stays until this order is completed (the runner ends it then):
      // turned down or unanswered, the customer can still order from it.
      navigation.replace('TableOrderSent', {
        orderKey: order?.key,
        tableId: table.tableId,
        tableNumber,
        restaurantName: table.restaurantName,
        reference,
        itemCount: lines.reduce((count, line) => count + line.quantity, 0),
        total,
      });
    } catch (e) {
      setError(
        (e as { message?: string })?.message || t('app.dineIn.sendFailed'),
      );
    } finally {
      runner.endPlacing();
    }
  }, [
    runner,
    sendTableOrder,
    menuCheck,
    validatePromotions,
    table,
    lines,
    promotions.status,
    promotions.byLine,
    dispatch,
    navigation,
  ]);

  const placeOrder = useCallback(async () => {
    // Never without the discounts the backend will expect.
    if (isLoading || isChecking || lines.length === 0 || promotions.status !== 'ready') {
      return;
    }
    setError(null);
    setIsChecking(true);
    const near = await proximity.ensureFresh();
    setIsChecking(false);

    switch (placeOrderStep({ hasSession: Boolean(session), isNear: near.ok })) {
      case 'not-near':
        setError(
          near.ok || near.reason === 'too-far'
            ? t('app.dineIn.notNear', { restaurant: table.restaurantName })
            : near.reason === 'no-venue-location'
              ? t('app.dineIn.noVenueOrder', { restaurant: table.restaurantName })
              : near.reason === 'imprecise'
                ? t('app.dineIn.impreciseMessage')
                : t('app.dineIn.allowLocationRetry'),
        );
        return;
      case 'sign-in':
        awaitingSignIn.current = true;
        navigation.navigate('SignIn');
        return;
      case 'send':
        await send();
    }
  }, [
    isLoading,
    isChecking,
    lines.length,
    promotions.status,
    proximity,
    session,
    table.restaurantName,
    navigation,
    send,
  ]);

  // Back from sign-in (or sign-up) with a session: finish what they started,
  // once the promotions have loaded again (signing in resets the cache).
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
      send();
    }
  }, [isFocused, session, promotions.status, send]);

  return { placeOrder, isPlacing: isLoading || isChecking, error };
}
