import React from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Icon } from '../../../components/ui';
import { colors, spacing } from '../../../theme';
import { t } from '../../../i18n/setup';
import { formatPrice } from '../../../utils';
import type { Money } from '../../../utils/format';
import type { TableSession } from '../dineInSlice';
import { footerNotice } from '../../promotions/orderGate';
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

  const notice = footerNotice(promotions.status, error);

  return (
    <View style={styles.body}>
      {notice === 'promotions' ? (
        <PromotionsNotice promotions={promotions} />
      ) : notice === 'error' ? (
        <AppText variant="caption" color="danger" align="center">
          {error}
        </AppText>
      ) : (
        <View style={styles.note}>
          <Icon name="store" size={14} color={colors.success} />
          <AppText variant="caption" color="textMuted">
            {t('app.dineIn.sentToTable', { table: table.tableId })}
          </AppText>
        </View>
      )}
      <Button
        label={t('checkout.placeOrder')}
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
