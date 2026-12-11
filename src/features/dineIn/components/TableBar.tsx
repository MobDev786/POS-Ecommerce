import React, { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText, Icon } from '../../../components/ui';
import { colors, radii, SCREEN_GUTTER, spacing } from '../../../theme';
import { t } from '../../../i18n/setup';

export type TableBarProps = {
  tableId: number;
  waiterLabel: string;
  waiterDisabled: boolean;
  onOpenChoices: () => void;
  onCallWaiter: () => void;
  onLeave: () => void;
};

/**
 * A strip on the restaurant screen while the customer is at a table: which
 * table, a waiter shortcut (shown whenever there is a table, as on the web),
 * and a way to leave the table.
 */
function TableBarBase({
  tableId,
  waiterLabel,
  waiterDisabled,
  onOpenChoices,
  onCallWaiter,
  onLeave,
}: TableBarProps) {
  return (
    <View style={styles.bar}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('app.dineIn.tableBarLabel', { table: tableId })}
        onPress={onOpenChoices}
        style={styles.table}>
        <Icon name="store" size={18} color={colors.accent} filled />
        <AppText variant="bodyStrong">{t('callWaiter.table', { table: tableId })}</AppText>
      </Pressable>

      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: waiterDisabled }}
        disabled={waiterDisabled}
        onPress={onCallWaiter}
        style={({ pressed }) => [styles.chip, (pressed || waiterDisabled) && styles.dim]}>
        <Icon name="bell" size={15} color={colors.text} />
        <AppText variant="captionStrong">{waiterLabel}</AppText>
      </Pressable>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('app.dineIn.leaveTable')}
        hitSlop={8}
        onPress={onLeave}
        style={({ pressed }) => [styles.chip, pressed && styles.dim]}>
        <AppText variant="captionStrong" color="textMuted">
          {t('app.dineIn.leave')}
        </AppText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginHorizontal: SCREEN_GUTTER,
    marginVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.xl,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  table: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: radii.pill,
    backgroundColor: colors.background,
  },
  dim: { opacity: 0.6 },
});

export const TableBar = memo(TableBarBase);
