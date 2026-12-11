import React from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Icon } from '../../../components/ui';
import { colors, spacing } from '../../../theme';
import { formatPrice } from '../../../utils';
import type { Money } from '../../../utils/format';
import { footerNotice } from '../../promotions/orderGate';
import { PromotionsNotice } from '../../promotions/components/PromotionsNotice';
import type { BasketPromotions } from '../../promotions/useBasketPromotions';
import { usePlaceDeliveryOrder } from '../usePlaceDeliveryOrder';
import { t } from '../../../i18n/setup';

/** The basket footer for a delivery order: the checks, then the restaurant. */
export function DeliveryOrderFooter({
  total,
  promotions,
}: {
  total: Money;
  promotions: BasketPromotions;
}) {
  const { placeOrder, isPlacing, error } = usePlaceDeliveryOrder(promotions);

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
          <Icon name="shield" size={14} color={colors.success} />
          <AppText variant="caption" color="textMuted">
            {t('checkout.secure')}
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
