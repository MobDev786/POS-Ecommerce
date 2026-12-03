import React from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Icon } from '../../../components/ui';
import { colors, spacing } from '../../../theme';
import { formatPrice } from '../../../utils';
import type { Money } from '../../../utils/format';
import { usePlaceDeliveryOrder } from '../usePlaceDeliveryOrder';

/** The basket footer for a delivery order: the checks, then the restaurant. */
export function DeliveryOrderFooter({ total }: { total: Money }) {
  const { placeOrder, isPlacing, error } = usePlaceDeliveryOrder();

  return (
    <View style={styles.body}>
      {error ? (
        <AppText variant="caption" color="danger" align="center">
          {error}
        </AppText>
      ) : (
        <View style={styles.note}>
          <Icon name="shield" size={14} color={colors.success} />
          <AppText variant="caption" color="textMuted">
            Secure checkout
          </AppText>
        </View>
      )}
      <Button
        label="Place order"
        trailingLabel={formatPrice(total)}
        iconRight="arrowRight"
        loading={isPlacing}
        disabled={isPlacing}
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
