import React, { useCallback } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { AppText, Icon, SheetModal } from '../../../components/ui';
import { t } from '../../../i18n/setup';
import type { RootStackParamList } from '../../../navigation/types';
import { colors, radii, spacing } from '../../../theme';
import { useAddressBook } from '../addressBook';
import { addressLabelText, labelIcon, labelKind } from '../addressLabels';
import { addressSummary } from '../addressRules';

export type AddressPickerSheetProps = {
  visible: boolean;
  onClose: () => void;
};

/**
 * The saved addresses in a sheet over the current screen. Tapping one makes
 * it the address the basket delivers to and closes the sheet.
 */
export function AddressPickerSheet({ visible, onClose }: AddressPickerSheetProps) {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { addresses, defaultAddress, choose } = useAddressBook();

  const pick = useCallback(
    (id: string) => {
      choose(id);
      onClose();
    },
    [choose, onClose],
  );

  const openForm = useCallback(
    (id?: string) => {
      onClose();
      navigation.navigate('AddressForm', id ? { id } : {});
    },
    [navigation, onClose],
  );

  return (
    <SheetModal visible={visible} title={t('checkout.deliveryAddress')} onClose={onClose}>
      {addresses.length === 0 ? (
        <AppText variant="body" color="textMuted" style={styles.intro}>
          {t('app.addresses.addFirst')}
        </AppText>
      ) : null}

      <ScrollView style={styles.list} bounces={false} showsVerticalScrollIndicator={false}>
        {addresses.map(address => {
          const isSelected = address.id === defaultAddress?.id;
          const label = addressLabelText(address.label);
          const line = addressSummary(address);
          return (
            <Pressable
              key={address.id}
              accessibilityRole="radio"
              accessibilityState={{ selected: isSelected }}
              accessibilityLabel={t('app.addresses.rowLabel', { label, line })}
              onPress={() => pick(address.id)}
              style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
              <View style={[styles.radio, isSelected && styles.radioSelected]}>
                {isSelected ? <View style={styles.radioDot} /> : null}
              </View>

              <Icon name={labelIcon(labelKind(address.label))} size={20} color={colors.textMuted} />

              <View style={styles.copy}>
                <AppText variant="bodyStrong" numberOfLines={1}>
                  {label}
                </AppText>
                <AppText variant="caption" color="textMuted" numberOfLines={2}>
                  {line}
                </AppText>
              </View>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('app.addresses.editLabel', { label })}
                hitSlop={10}
                onPress={() => openForm(address.id)}
                style={({ pressed }) => [styles.edit, pressed && styles.pressed]}>
                <AppText variant="captionStrong" color="textAccent">
                  {t('app.addresses.edit')}
                </AppText>
              </Pressable>
            </Pressable>
          );
        })}
      </ScrollView>

      <Pressable
        accessibilityRole="button"
        onPress={() => openForm()}
        style={({ pressed }) => [styles.addRow, pressed && styles.pressed]}>
        <Icon name="plus" size={18} color={colors.accentPressed} />
        <AppText variant="bodyStrong" color="textAccent">
          {t('app.addresses.addNew')}
        </AppText>
      </Pressable>
    </SheetModal>
  );
}

const styles = StyleSheet.create({
  intro: { marginBottom: spacing.md },
  list: { flexGrow: 0, maxHeight: 360 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.divider,
  },
  copy: { flex: 1, gap: spacing.xxs },
  edit: { paddingVertical: spacing.xs, paddingLeft: spacing.sm },
  radio: {
    width: 22,
    height: 22,
    borderRadius: radii.pill,
    borderWidth: 2,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioSelected: { borderColor: colors.accent, backgroundColor: colors.accent },
  radioDot: { width: 8, height: 8, borderRadius: radii.pill, backgroundColor: colors.surface },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.lg },
  pressed: { opacity: 0.7 },
});
