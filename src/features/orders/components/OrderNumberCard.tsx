import React, { memo } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Icon } from '../../../components/ui';
import { colors, radii, spacing } from '../../../theme';

/** "ORDER NUMBER  #237": the receipt code the restaurant knows the order by. */
function OrderNumberCardBase({ receiptCode }: { receiptCode?: string }) {
  if (!receiptCode) {
    return null;
  }
  return (
    <View style={styles.card} accessible accessibilityLabel={`Order number ${receiptCode}`}>
      <View style={styles.label}>
        <Icon name="card" size={16} color={colors.textMuted} />
        <AppText variant="label" color="textMuted">
          ORDER NUMBER
        </AppText>
      </View>
      <AppText variant="h2">#{receiptCode}</AppText>
    </View>
  );
}

export const OrderNumberCard = memo(OrderNumberCardBase);

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.border,
    backgroundColor: colors.accentSurface,
  },
  label: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
