import React, { useCallback, useEffect, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { AppText, Button, SheetModal } from '../../../components/ui';
import { navigationRef } from '../../../navigation/navigationRef';
import { useAppDispatch, useAppSelector } from '../../../store/hooks';
import { spacing } from '../../../theme';
import { t } from '../../../i18n/setup';
import { basketStores, selectBasket } from '../../basket/basketSlice';
import { deliverySwitchDestination, shouldOfferTableResume } from '../arrivalBasket';
import { selectActiveTable, selectPendingLink, tableEnded } from '../dineInSlice';
import { isTableBasket } from '../tableCheckout';

/** Once per launch: a resumed app keeps its JS, so this stays true. */
let askedThisLaunch = false;

/**
 * After the app was killed mid table order: carry on at the table, or switch
 * to delivery — straight to the basket when it has items, home when not. The
 * basket stays either way.
 */
export function TableResumePrompt({ isNavigationReady }: { isNavigationReady: boolean }) {
  const dispatch = useAppDispatch();
  const table = useAppSelector(state => selectActiveTable(state));
  const basket = useAppSelector(selectBasket);
  const [open, setOpen] = useState(false);
  const pendingLink = useAppSelector(selectPendingLink);

  // A table link scanned while this is up answers it: the link takes over.
  useEffect(() => {
    if (pendingLink) {
      setOpen(false);
    }
  }, [pendingLink]);

  useEffect(() => {
    if (!isNavigationReady || askedThisLaunch) {
      return;
    }
    askedThisLaunch = true;
    Linking.getInitialURL()
      .catch(() => null)
      .then(url => {
        if (shouldOfferTableResume(table, url ?? null)) {
          setOpen(true);
        }
      });
    // Decided once, with the table as it was restored at launch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isNavigationReady]);

  const close = useCallback(() => setOpen(false), []);

  const continueAtTable = useCallback(() => {
    setOpen(false);
    if (table && navigationRef.isReady()) {
      navigationRef.navigate('Merchant', { merchantId: table.merchantId });
    }
  }, [table]);

  const switchToDelivery = useCallback(() => {
    setOpen(false);
    dispatch(tableEnded());
    if (!navigationRef.isReady()) {
      return;
    }
    if (deliverySwitchDestination(basket.lines.length) === 'basket') {
      navigationRef.navigate('Basket');
    } else {
      navigationRef.reset({ index: 0, routes: [{ name: 'Main', params: { screen: 'HomeTab' } }] });
    }
  }, [dispatch, basket.lines.length]);

  if (!table) {
    return null;
  }

  const itemCount = isTableBasket(table, basketStores(basket.lines))
    ? basket.lines.reduce((sum, line) => sum + line.quantity, 0)
    : 0;
  const message =
    itemCount > 0
      ? t('app.dineIn.resumeWithItems', { count: itemCount })
      : t('app.dineIn.resumeEmpty', { restaurant: table.restaurantName });

  return (
    <SheetModal
      visible={open}
      title={t('app.dineIn.resumeTitle', { table: table.tableId, restaurant: table.restaurantName })}
      onClose={close}>
      <View style={styles.body}>
        <AppText variant="body" color="textMuted">
          {message}
        </AppText>
        <Button label={t('app.dineIn.continueAtTable')} iconLeft="store" onPress={continueAtTable} />
        <Button label={t('app.dineIn.switchToDelivery')} variant="outline" onPress={switchToDelivery} />
      </View>
    </SheetModal>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.md, paddingTop: spacing.sm },
});
