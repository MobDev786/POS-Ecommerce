import React, { memo, useCallback } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText, Badge, Icon } from '../../../components/ui';
import { colors, radii, spacing } from '../../../theme';
import { formatPrice } from '../../../utils';
import type { OptionId, ProductOption, ProductOptionGroup } from '../../../types';
import { t } from '../../../i18n/setup';

export type OptionGroupBlockProps = {
  group: ProductOptionGroup;
  selectedIds: readonly OptionId[];
  onToggle: (group: ProductOptionGroup, option: ProductOption) => void;
  /** Replaces the "Choose …" line, e.g. for a recipe's optional extras. */
  subtitle?: string;
  /** Checkboxes even when only one can be ticked, so a lone choice can be unticked. */
  checkboxes?: boolean;
};

/**
 * One block of choices. A group that allows a single selection renders as
 * radios, more than one as checkboxes — the server's `maxSelections` decides,
 * so a menu change never needs an app release.
 */
function OptionGroupBlockBase({
  group,
  selectedIds,
  onToggle,
  subtitle: subtitleOverride,
  checkboxes = false,
}: OptionGroupBlockProps) {
  const isSingle = !checkboxes && group.maxSelections === 1;
  const isRequired = group.minSelections > 0;
  const atLimit = selectedIds.length >= group.maxSelections;

  const subtitle =
    subtitleOverride ??
    (isSingle
      ? 'Choose 1'
      : `Choose up to ${group.maxSelections}${
          selectedIds.length > 0 ? ` · ${t('item.selected', { count: selectedIds.length })}` : ''
        }`);

  const handlePress = useCallback(
    (option: ProductOption) => onToggle(group, option),
    [group, onToggle],
  );

  return (
    <View style={styles.block}>
      <View style={styles.header}>
        <View style={styles.headerCopy}>
          <AppText variant="h3">{group.name}</AppText>
          <AppText variant="caption" color="textMuted">
            {subtitle}
          </AppText>
        </View>
        <Badge
          label={
            isRequired
              ? t('item.required')
              : selectedIds.length > 0
                ? t('item.selected', { count: selectedIds.length })
                : t('item.optional')
          }
          tone={isRequired || selectedIds.length > 0 ? 'solid' : 'neutral'}
          style={isRequired || selectedIds.length > 0 ? styles.requiredBadge : undefined}
        />
      </View>

      <View style={styles.options}>
        {group.options.map(option => {
          const isSelected = selectedIds.includes(option.id);
          // A full multi-select group locks its unchosen options rather than
          // silently dropping an earlier pick.
          const isLocked = !option.isAvailable || (!isSingle && atLimit && !isSelected);

          return (
            <Pressable
              key={option.id}
              accessibilityRole={isSingle ? 'radio' : 'checkbox'}
              accessibilityState={{ checked: isSelected, disabled: isLocked }}
              disabled={isLocked}
              onPress={() => handlePress(option)}
              style={({ pressed }) => [
                styles.option,
                isSelected && styles.optionSelected,
                isLocked && styles.optionLocked,
                pressed && styles.pressed,
              ]}>
              <View
                style={[
                  isSingle ? styles.radio : styles.checkbox,
                  isSelected && styles.controlSelected,
                ]}>
                {isSelected ? (
                  isSingle ? (
                    <View style={styles.radioDot} />
                  ) : (
                    <Icon name="check" size={13} color={colors.textInverse} />
                  )
                ) : null}
              </View>

              <AppText variant="bodyStrong" style={styles.optionName}>
                {option.name}
              </AppText>

              {!option.isAvailable ? (
                <AppText variant="caption" color="textMuted">
                  {t('item.outOfStock')}
                </AppText>
              ) : option.priceDelta > 0 ? (
                <AppText variant="priceSmall" color={isSelected ? 'text' : 'textSubtle'}>
                  +{formatPrice(option.priceDelta)}
                </AppText>
              ) : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: spacing.md },
  options: { gap: spacing.sm },
  header: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: spacing.md },
  headerCopy: { flex: 1, gap: spacing.xxs },
  requiredBadge: { backgroundColor: colors.primary },

  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 56,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.lg,
    borderWidth: 1.5,
    borderColor: colors.surfaceMuted,
    backgroundColor: colors.surfaceMuted,
  },
  optionSelected: { backgroundColor: colors.accentSurface, borderColor: colors.accent },
  optionLocked: { opacity: 0.45 },
  optionName: { flex: 1 },

  radio: {
    width: 24,
    height: 24,
    borderRadius: radii.pill,
    borderWidth: 2,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: { width: 11, height: 11, borderRadius: radii.pill, backgroundColor: colors.surface },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: radii.sm,
    borderWidth: 2,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  controlSelected: { backgroundColor: colors.accent, borderColor: colors.accent },
  pressed: { opacity: 0.7 },
});

export const OptionGroupBlock = memo(OptionGroupBlockBase);
