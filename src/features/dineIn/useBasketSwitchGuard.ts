import { useCallback } from 'react';
import { Alert } from 'react-native';

import { useAppSelector } from '../../store/hooks';
import type { MerchantId } from '../../types';
import { selectBasket } from '../basket/basketSlice';
import { selectActiveTable } from './dineInSlice';
import { needsBasketSwitchConfirm } from './tableCheckout';

/**
 * Wraps "add to basket": when the add would replace a table order with
 * another restaurant's basket, ask first; otherwise add straight away.
 */
export function useBasketSwitchGuard() {
  const table = useAppSelector(state => selectActiveTable(state));
  const basket = useAppSelector(selectBasket);

  return useCallback(
    (merchantId: MerchantId, add: () => void) => {
      const current = {
        merchantId: basket.merchantId,
        lineCount: basket.lines.length,
      };
      if (!needsBasketSwitchConfirm(table, current, merchantId)) {
        add();
        return;
      }
      Alert.alert(
        'Start a new basket?',
        `Your basket has your order for table ${table?.tableId} at ${basket.merchantName}. Adding this item will remove it.`,
        [
          { text: 'Keep my order', style: 'cancel' },
          { text: 'Start new basket', style: 'destructive', onPress: add },
        ],
      );
    },
    [table, basket.merchantId, basket.merchantName, basket.lines.length],
  );
}
