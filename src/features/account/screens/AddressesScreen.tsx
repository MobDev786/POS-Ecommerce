import React, { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Screen, ScreenHeader } from '../../../components/layout';
import { AppText, Button, Icon } from '../../../components/ui';
import { colors, radii, SCREEN_GUTTER, spacing, surfaces } from '../../../theme';
import type { RootStackParamList } from '../../../navigation/types';
import { useAddressBook } from '../../addresses/addressBook';
import { addressSummary, isHomeLabel } from '../../addresses/addressRules';
import { t } from '../../../i18n/setup';

/**
 * The signed-in customer's delivery addresses, kept on the phone. Choosing
 * one makes it the default the basket delivers to.
 */
export function AddressesScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const insets = useSafeAreaInsets();
  const { isSignedIn, addresses, defaultAddress, choose } = useAddressBook();
  // The default can change while this screen is open (an address added from
  // here becomes it), so follow it until the customer picks one themselves.
  const [pickedId, setSelectedId] = useState<string>();
  const selectedId =
    pickedId && addresses.some(address => address.id === pickedId) ? pickedId : defaultAddress?.id;

  const confirm = useCallback(() => {
    if (selectedId) {
      choose(selectedId);
    }
    navigation.goBack();
  }, [choose, navigation, selectedId]);

  if (!isSignedIn) {
    return (
      <Screen edges={['top']}>
        <ScreenHeader title={t('checkout.deliveryAddress')} />
        <View style={styles.content}>
          <AppText variant="body" color="textMuted">
            {t('app.addresses.signInToSave')}
          </AppText>
          <Button label={t('headings.login.signIn')} onPress={() => navigation.navigate('SignIn')} />
        </View>
      </Screen>
    );
  }

  return (
    <Screen edges={['top']}>
      <ScreenHeader title={t('checkout.deliveryAddress')} />

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <AppText variant="body" color="textMuted">
          {addresses.length > 0
            ? t('app.addresses.choose')
            : t('app.addresses.addFirst')}
        </AppText>

        <View style={styles.list}>
          {addresses.map(address => {
            const isSelected = address.id === selectedId;
            const line = addressSummary(address);
            return (
              <Pressable
                key={address.id}
                accessibilityRole="radio"
                accessibilityState={{ selected: isSelected }}
                accessibilityLabel={t('app.addresses.rowLabel', { label: address.label || t('app.addresses.address'), line })}
                onPress={() => setSelectedId(address.id)}
                style={[styles.row, isSelected && styles.rowSelected]}>
                <View style={[styles.icon, isSelected && styles.iconSelected]}>
                  <Icon
                    name={isHomeLabel(address.label) ? 'home' : 'pin'}
                    size={18}
                    color={isSelected ? colors.accentPressed : colors.textMuted}
                  />
                </View>

                <View style={styles.copy}>
                  <AppText variant="bodyStrong">{address.label || t('app.addresses.address')}</AppText>
                  <AppText variant="caption" color="textMuted">
                    {line}
                  </AppText>
                </View>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('app.addresses.editLabel', { label: address.label || t('app.addresses.address') })}
                  hitSlop={8}
                  onPress={() => navigation.navigate('AddressForm', { id: address.id })}>
                  <AppText variant="captionStrong" color="textAccent">
                    {t('app.addresses.edit')}
                  </AppText>
                </Pressable>

                <View style={[styles.radio, isSelected && styles.radioSelected]}>
                  {isSelected ? <View style={styles.radioDot} /> : null}
                </View>
              </Pressable>
            );
          })}
        </View>

        <Pressable
          accessibilityRole="button"
          style={styles.addRow}
          onPress={() => navigation.navigate('AddressForm', {})}>
          <Icon name="plus" size={16} color={colors.accentPressed} />
          <AppText variant="captionStrong" color="textAccent">
            {t('app.addresses.addNew')}
          </AppText>
        </Pressable>
      </ScrollView>

      {addresses.length > 0 ? (
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}>
          <Button label={t('app.addresses.deliverHere')} onPress={confirm} />
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: SCREEN_GUTTER, gap: spacing.lg },
  list: { gap: spacing.md },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    ...surfaces.outlined,
  },
  rowSelected: { borderColor: colors.accent },
  icon: {
    width: 40,
    height: 40,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconSelected: { backgroundColor: colors.accentSoft },
  copy: { flex: 1, gap: spacing.xxs },
  radio: {
    width: 24,
    height: 24,
    borderRadius: radii.pill,
    borderWidth: 2,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioSelected: { borderColor: colors.accent, backgroundColor: colors.accent },
  radioDot: { width: 10, height: 10, borderRadius: radii.pill, backgroundColor: colors.surface },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm },
  footer: {
    paddingHorizontal: SCREEN_GUTTER,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.divider,
    backgroundColor: colors.surface,
  },
});
