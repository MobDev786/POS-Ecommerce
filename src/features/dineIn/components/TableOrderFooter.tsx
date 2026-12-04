import React from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Icon } from '../../../components/ui';
import { colors, spacing } from '../../../theme';
import { formatPrice } from '../../../utils';
import type { Money } from '../../../utils/format';
import type { TableSession } from '../dineInSlice';
import { PromotionsNotice } from '../../promotions/components/PromotionsNotice';
import type { BasketPromotions } from '../../promotions/useBasketPromotions';
import { usePlaceTableOrder } from '../usePlaceTableOrder';

/**
 * The basket footer for a table order: no payment step, the order goes
 * straight to the restaurant. Mounted only for table baskets, so the
 * location check never runs for a delivery order.
 */
export function TableOrderFooter({
  table,
  total,
  promotions,
}: {
  table: TableSession;
  total: Money;
  promotions: BasketPromotions;
}) {
  const { placeOrder, isPlacing, error } = usePlaceTableOrder(table, promotions);

  return (
    <View style={styles.body}>
      {error ? (
        <AppText variant="caption" color="danger" align="center">
          {error}
        </AppText>
      ) : promotions.status !== 'ready' ? (
        <PromotionsNotice promotions={promotions} />
      ) : (
        <View style={styles.note}>
          <Icon name="store" size={14} color={colors.success} />
          <AppText variant="caption" color="textMuted">
            Sent to table {table.tableId}
          </AppText>
        </View>
      )}
      <Button
        label="Place order"
        trailingLabel={formatPrice(total)}
        iconRight="arrowRight"
        loading={isPlacing || promotions.status === 'loading'}
        disabled={isPlacing || promotions.status !== 'ready'}
        onPress={placeOrder}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.sm },
  note: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
});
