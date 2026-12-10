import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText, Icon, TextField } from '../../../components/ui';
import { t } from '../../../i18n/setup';
import { colors, radii, spacing } from '../../../theme';
import { ADDRESS_KINDS, kindText, labelIcon, type AddressKind } from '../addressLabels';

export type AddressLabelPickerProps = {
  kind: AddressKind | null;
  otherName: string;
  onKindChange: (kind: AddressKind | null) => void;
  onOtherNameChange: (name: string) => void;
};

/**
 * Home / Work / Apartment / Other as four even tiles in one row; Other opens a
 * field for the place's own name. The section around it carries the title.
 */
export function AddressLabelPicker({ kind, otherName, onKindChange, onOtherNameChange }: AddressLabelPickerProps) {
  return (
    <View style={styles.wrap}>
      <View accessibilityRole="radiogroup" accessibilityLabel={t('app.addresses.label')} style={styles.options}>
        {ADDRESS_KINDS.map(option => {
          const selected = option === kind;
          return (
            <Pressable
              key={option}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              onPress={() => onKindChange(selected ? null : option)}
              style={({ pressed }) => [styles.option, selected && styles.selected, pressed && styles.pressed]}>
              <View style={[styles.iconBubble, selected && styles.iconBubbleSelected]}>
                <Icon
                  name={labelIcon(option)}
                  filled={selected}
                  size={18}
                  color={selected ? colors.textInverse : colors.textMuted}
                />
              </View>
              <AppText
                variant="captionStrong"
                color={selected ? 'textAccent' : 'text'}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.8}>
                {kindText(option)}
              </AppText>
            </Pressable>
          );
        })}
      </View>

      {kind === 'other' ? (
        <TextField
          icon="pin"
          placeholder={t('app.addresses.otherPlaceholder')}
          value={otherName}
          onChangeText={onOtherNameChange}
          autoFocus
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.md },
  options: { flexDirection: 'row', gap: spacing.sm },
  option: {
    flex: 1,
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xs,
    borderRadius: radii.lg,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  selected: { borderColor: colors.accent, backgroundColor: colors.accentSurface },
  pressed: { opacity: 0.85, transform: [{ scale: 0.97 }] },
  iconBubble: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceMuted,
  },
  iconBubbleSelected: { backgroundColor: colors.accent },
});
