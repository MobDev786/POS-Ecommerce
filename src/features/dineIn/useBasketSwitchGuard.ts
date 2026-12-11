import { useCallback } from 'react';

import { showDialog } from '../../components/ui';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import type { MerchantId } from '../../types';
import { t } from '../../i18n/setup';
import { basketCleared, selectBasket } from '../basket/basketSlice';
import { selectActiveTable } from './dineInSlice';
import { basketSwitchPrompt } from './tableCheckout';

/**
 * Wraps "add to basket": when the add would replace a table order with
 * another restaurant's basket, ask first; otherwise add straight away.
 */
export function useBasketSwitchGuard() {
  const table = useAppSelector(state => selectActiveTable(state));
  const basket = useAppSelector(selectBasket);
  const dispatch = useAppDispatch();

  return useCallback(
    (merchantId: MerchantId, add: () => void) => {
      const current = { merchantId: basket.merchantId, lineCount: basket.lines.length };
      const prompt = basketSwitchPrompt(table, current, merchantId);
      if (!prompt || !table) {
        add();
        return;
      }
      const message =
        prompt === 'table-order'
          ? t('app.dineIn.switchTableOrder', { table: table.tableId })
          : t('app.dineIn.switchOtherStore', { store: basket.merchantName, table: table.tableId });
      showDialog(t('app.dineIn.switchTitle'), message, [
        { text: t('app.dineIn.keepBasket'), style: 'cancel' },
        {
          text: t('app.dineIn.startNewBasket'),
          style: 'destructive',
          // Adding no longer replaces the basket (it holds several stores), so
          // a table order and a delivery basket never mix: start over first.
          onPress: () => {
            dispatch(basketCleared());
            add();
          },
        },
      ]);
    },
    [table, basket.merchantId, basket.merchantName, basket.lines.length, dispatch],
  );
}
