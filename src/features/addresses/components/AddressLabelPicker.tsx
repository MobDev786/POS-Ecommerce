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

/** Home / Work / Apartment / Other; Other opens a field for the place's own name. */
export function AddressLabelPicker({ kind, otherName, onKindChange, onOtherNameChange }: AddressLabelPickerProps) {
  return (
    <View style={styles.wrap}>
      <AppText variant="label" color="textMuted" style={styles.title}>
        {t('app.addresses.label')}
      </AppText>

      <View accessibilityRole="radiogroup" style={styles.options}>
        {ADDRESS_KINDS.map(option => {
          const selected = option === kind;
          return (
            <Pressable
              key={option}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              onPress={() => onKindChange(selected ? null : option)}
              style={({ pressed }) => [styles.option, selected && styles.selected, pressed && styles.pressed]}>
              <Icon
                name={labelIcon(option)}
                filled={selected}
                size={16}
                color={selected ? colors.accentPressed : colors.textMuted}
              />
              <AppText variant="captionStrong" color={selected ? 'textAccent' : 'text'}>
                {kindText(option)}
              </AppText>
            </Pressable>
          );
        })}
      </View>

      {kind === 'other' ? (
        <TextField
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
  wrap: { gap: spacing.sm },
  title: { marginLeft: spacing.xxs },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    height: 40,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  selected: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  pressed: { opacity: 0.85 },
});
