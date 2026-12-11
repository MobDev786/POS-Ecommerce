import React, { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { colors, radii, spacing } from '../../theme';
import { AppText } from './Text';
import { Icon } from './Icon';
import { t } from '../../i18n/setup';

export type QuantityStepperProps = {
  quantity: number;
  onIncrement: () => void;
  onDecrement: () => void;
  min?: number;
  max?: number;
  compact?: boolean;
};

/**
 * −  2  +  in one soft pill, the app's one quantity control: product page,
 * basket, grocery tiles. Orange signs, like every "+" in the app.
 */
function QuantityStepperBase({
  quantity,
  onIncrement,
  onDecrement,
  min = 0,
  max = 99,
  compact = false,
}: QuantityStepperProps) {
  const size = compact ? 32 : 44;
  const icon = compact ? 16 : 20;
  return (
    <View style={[styles.row, compact && styles.rowCompact]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('item.decrease')}
        disabled={quantity <= min}
        onPress={onDecrement}
        style={({ pressed }) => [
          styles.button,
          { width: size, height: size },
          quantity <= min && styles.disabled,
          pressed && styles.pressed,
        ]}>
        <Icon name="minus" size={icon} color={colors.accent} />
      </Pressable>

      <AppText variant="bodyStrong" style={styles.value}>
        {quantity}
      </AppText>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('item.increase')}
        disabled={quantity >= max}
        onPress={onIncrement}
        style={({ pressed }) => [
          styles.button,
          { width: size, height: size },
          quantity >= max && styles.disabled,
          pressed && styles.pressed,
        ]}>
        <Icon name="plus" size={icon} color={colors.accent} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    padding: spacing.xs,
    borderRadius: radii.lg,
    backgroundColor: colors.surfaceMuted,
  },
  rowCompact: { gap: 0, padding: 2, borderRadius: radii.pill },
  button: { alignItems: 'center', justifyContent: 'center', borderRadius: radii.pill },
  value: { minWidth: 22, textAlign: 'center' },
  disabled: { opacity: 0.35 },
  pressed: { opacity: 0.8, transform: [{ scale: 0.92 }] },
});

export const QuantityStepper = memo(QuantityStepperBase);
