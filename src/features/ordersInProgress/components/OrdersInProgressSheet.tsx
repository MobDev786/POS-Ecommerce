import React, { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText, Icon, SheetModal } from '../../../components/ui';
import { colors, radii, spacing } from '../../../theme';
import { IN_PROGRESS } from '../copy';
import { stage, type OrderInProgress } from '../orderRules';
import { useNow } from './OrdersInProgressList';

/**
 * The orders in progress, from the Home count card: one line each (where it
 * is and how it stands); choosing one opens its progress.
 */
function OrdersInProgressSheetBase({
  visible,
  orders,
  onClose,
  onOpen,
}: {
  visible: boolean;
  orders: readonly OrderInProgress[];
  onClose: () => void;
  onOpen: (order: OrderInProgress) => void;
}) {
  const now = useNow();

  return (
    <SheetModal visible={visible} title={IN_PROGRESS.title} onClose={onClose}>
      <View style={styles.list}>
        {orders.map((order, index) => {
          const current = stage(order, now);
          const needsCustomer = order.status === 'rejected' || order.status === 'attention';
          const store = order.storeName || IN_PROGRESS.theRestaurant;
          const number = `#${order.receiptCode || order.orderId}`;
          const status = IN_PROGRESS.stage[current.id];
          return (
            <Pressable
              key={order.key}
              accessibilityRole="button"
              accessibilityLabel={`${store}, ${number}, ${status}`}
              onPress={() => onOpen(order)}
              style={({ pressed }) => [styles.row, index > 0 && styles.divider, pressed && styles.pressed]}>
              <View style={[styles.dot, needsCustomer ? styles.dotAlert : order.status === 'confirmed' ? styles.dotDone : styles.dotWaiting]} />
              <View style={styles.text}>
                <AppText variant="bodyStrong" numberOfLines={1}>
                  {store}
                </AppText>
                <AppText variant="caption" color={needsCustomer ? 'danger' : 'textMuted'} numberOfLines={1}>
                  {`${number} · ${status}`}
                </AppText>
              </View>
              <Icon name="chevronRight" size={18} color={colors.textMuted} />
            </Pressable>
          );
        })}
      </View>
    </SheetModal>
  );
}

const styles = StyleSheet.create({
  list: { paddingBottom: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  pressed: { opacity: 0.6 },
  dot: { width: 10, height: 10, borderRadius: radii.pill },
  dotWaiting: { backgroundColor: colors.accent },
  dotDone: { backgroundColor: colors.success },
  dotAlert: { backgroundColor: colors.danger },
  text: { flex: 1, gap: spacing.xxs },
});

export const OrdersInProgressSheet = memo(OrdersInProgressSheetBase);
