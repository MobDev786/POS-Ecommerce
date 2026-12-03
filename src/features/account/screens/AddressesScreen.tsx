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
import { addressSummary } from '../../addresses/addressRules';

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
        <ScreenHeader title="Delivery address" />
        <View style={styles.content}>
          <AppText variant="body" color="textMuted">
            Sign in to save the addresses you order to.
          </AppText>
          <Button label="Sign in" onPress={() => navigation.navigate('SignIn')} />
        </View>
      </Screen>
    );
  }

  return (
    <Screen edges={['top']}>
      <ScreenHeader title="Delivery address" />

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <AppText variant="body" color="textMuted">
          {addresses.length > 0
            ? 'Choose where this order should go.'
            : 'Add the address your order should go to.'}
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
                accessibilityLabel={`${address.label || 'Address'}, ${line}`}
                onPress={() => setSelectedId(address.id)}
                style={[styles.row, isSelected && styles.rowSelected]}>
                <View style={[styles.icon, isSelected && styles.iconSelected]}>
                  <Icon
                    name={address.label.toLowerCase() === 'home' ? 'home' : 'pin'}
                    size={18}
                    color={isSelected ? colors.accentPressed : colors.textMuted}
                  />
                </View>

                <View style={styles.copy}>
                  <AppText variant="bodyStrong">{address.label || 'Address'}</AppText>
                  <AppText variant="caption" color="textMuted">
                    {line}
                  </AppText>
                </View>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Edit ${address.label || 'address'}`}
                  hitSlop={8}
                  onPress={() => navigation.navigate('AddressForm', { id: address.id })}>
                  <AppText variant="captionStrong" color="textAccent">
                    Edit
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
            Add a new address
          </AppText>
        </Pressable>
      </ScrollView>

      {addresses.length > 0 ? (
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}>
          <Button label="Deliver here" onPress={confirm} />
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
