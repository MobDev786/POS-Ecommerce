import React, { useCallback, useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';

import { Screen, ScreenHeader } from '../../../components/layout';
import { AppText, Button, TextField } from '../../../components/ui';
import { useFooterInset } from '../../../hooks/useFooterInset';
import type { RootStackParamList } from '../../../navigation/types';
import { useAppSelector } from '../../../store/hooks';
import { colors, SCREEN_GUTTER, spacing } from '../../../theme';
import { useAddressBook } from '../addressBook';
import {
  ADDRESS_ERROR_TEXT,
  validateAddress,
  type AddressError,
  type DeliveryAddress,
} from '../addressRules';
import { locateAddress } from '../locateAddress';

type TextKey = Exclude<keyof DeliveryAddress, 'id' | 'latitude' | 'longitude' | 'isDefault'>;

/**
 * Add or edit a delivery address. The phone is the rider's number for this
 * address, prefilled from the account when the app has one.
 */
export function AddressFormScreen() {
  const navigation = useNavigation();
  const footerInset = useFooterInset();
  const { params } = useRoute<RouteProp<RootStackParamList, 'AddressForm'>>();
  const { addresses, save, remove } = useAddressBook();
  const user = useAppSelector(state => state.auth.session?.user);

  const existing = addresses.find(address => address.id === params.id);
  const [draft, setDraft] = useState<DeliveryAddress>(
    () =>
      existing ?? {
        id: `a_${Date.now()}`,
        label: addresses.length === 0 ? 'Home' : '',
        recipientName: user ? `${user.firstName} ${user.lastName}`.trim() : '',
        recipientPhone: user?.phone ?? '',
        addressLine1: '',
        addressLine2: '',
        city: '',
        postalCode: '',
        notes: '',
        latitude: null,
        longitude: null,
        isDefault: false,
      },
  );
  const [error, setError] = useState<AddressError | null>(null);
  const [locating, setLocating] = useState(false);

  const set = (key: TextKey) => (value: string) => setDraft(current => ({ ...current, [key]: value }));

  const useMyLocation = useCallback(async () => {
    setLocating(true);
    const result = await locateAddress();
    setLocating(false);
    if (result === 'denied') {
      Alert.alert('Location is off', 'Allow location access to fill in your address, or type it in.');
      return;
    }
    if (result === 'unavailable') {
      Alert.alert("Couldn't find you", 'Type your address in instead.');
      return;
    }
    setDraft(current => ({
      ...current,
      latitude: result.latitude,
      longitude: result.longitude,
      ...(result.fields
        ? Object.fromEntries(Object.entries(result.fields).filter(([, value]) => value))
        : {}),
    }));
    if (!result.fields) {
      Alert.alert('Location saved', "We couldn't look up the street. Please type it in.");
    }
  }, []);

  const onSave = useCallback(() => {
    const verdict = validateAddress(draft);
    if (!verdict.ok) {
      setError(verdict.error);
      return;
    }
    save(draft);
    navigation.goBack();
  }, [draft, save, navigation]);

  const onDelete = useCallback(() => {
    remove(draft.id);
    navigation.goBack();
  }, [draft.id, remove, navigation]);

  const fieldError = (code: AddressError[]) =>
    error && code.includes(error) ? ADDRESS_ERROR_TEXT[error] : undefined;

  return (
    <Screen edges={['top']}>
      <ScreenHeader title={existing ? 'Edit address' : 'New address'} />

      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        <Button
          label={locating ? 'Finding you…' : 'Use my location'}
          variant="secondary"
          disabled={locating}
          onPress={useMyLocation}
        />

        <TextField label="Label" placeholder="Home, Work…" value={draft.label} onChangeText={set('label')} />
        <TextField
          label="Street and house number"
          value={draft.addressLine1}
          onChangeText={set('addressLine1')}
          error={fieldError(['address-missing'])}
        />
        <TextField label="Area (optional)" value={draft.addressLine2} onChangeText={set('addressLine2')} />
        <View style={styles.row}>
          <TextField label="City" value={draft.city} onChangeText={set('city')} containerStyle={styles.half} />
          <TextField
            label="Postcode"
            value={draft.postalCode}
            onChangeText={set('postalCode')}
            containerStyle={styles.half}
          />
        </View>
        <TextField label="Name" value={draft.recipientName} onChangeText={set('recipientName')} />
        <TextField
          label="Phone"
          placeholder="+356 7912 3456"
          keyboardType="phone-pad"
          value={draft.recipientPhone}
          onChangeText={set('recipientPhone')}
          error={fieldError(['phone-missing', 'phone-invalid'])}
          hint="The rider calls this number."
        />
        <TextField
          label="Notes for the rider (optional)"
          placeholder="Ring twice"
          value={draft.notes}
          onChangeText={set('notes')}
        />

        {existing ? (
          <Button label="Delete address" variant="ghost" onPress={onDelete} />
        ) : null}
        {draft.latitude !== null ? (
          <AppText variant="caption" color="textMuted">
            Location saved with this address.
          </AppText>
        ) : null}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: footerInset }]}>
        <Button label="Save address" onPress={onSave} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: SCREEN_GUTTER, gap: spacing.lg, paddingBottom: spacing.huge },
  row: { flexDirection: 'row', gap: spacing.md },
  half: { flex: 1 },
  footer: {
    paddingHorizontal: SCREEN_GUTTER,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.divider,
    backgroundColor: colors.surface,
  },
});
