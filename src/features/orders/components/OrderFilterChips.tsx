import React, { memo } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '../../../components/ui';
import { colors, radii, SCREEN_GUTTER, spacing } from '../../../theme';
import { filterLabel, ORDERS_FILTERS, type OrdersFilter } from '../orderProgress';
import { t } from '../../../i18n/setup';

/**
 * My orders' status chips, each with how many orders it holds, as the web's:
 * All, Preparing, Ready, Out for delivery, Delivered, Cancelled.
 */
function OrderFilterChipsBase({
  value,
  counts,
  onChange,
}: {
  value: OrdersFilter;
  counts: Record<OrdersFilter, number>;
  onChange: (filter: OrdersFilter) => void;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityRole="tablist"
      accessibilityLabel={t('app.orders.filterLabel')}
      style={styles.scroller}
      contentContainerStyle={styles.row}>
      {ORDERS_FILTERS.map(filter => {
        const selected = filter === value;
        const label = filterLabel(filter);
        return (
          <Pressable
            key={filter}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={`${label}, ${counts[filter]}`}
            onPress={() => onChange(filter)}
            style={({ pressed }) => [styles.chip, selected ? styles.selected : styles.unselected, pressed && styles.pressed]}>
            <AppText variant="captionStrong" color={selected ? 'textInverse' : 'text'}>
              {label}
            </AppText>
            <View style={styles.count}>
              <AppText variant="label" color="text">
                {counts[filter]}
              </AppText>
            </View>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export const OrderFilterChips = memo(OrderFilterChipsBase);

const styles = StyleSheet.create({
  // Edge to edge, so the chips scroll under the page's gutters.
  scroller: { marginHorizontal: -SCREEN_GUTTER },
  row: { gap: spacing.sm, paddingHorizontal: SCREEN_GUTTER },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    height: 38,
    paddingLeft: spacing.md,
    paddingRight: spacing.sm,
    borderRadius: radii.md,
    borderWidth: 1,
  },
  selected: { backgroundColor: colors.primary, borderColor: colors.primary },
  unselected: { backgroundColor: colors.surface, borderColor: colors.border },
  count: {
    minWidth: 20,
    height: 20,
    paddingHorizontal: spacing.xs,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accentBright,
  },
  pressed: { opacity: 0.85 },
});
