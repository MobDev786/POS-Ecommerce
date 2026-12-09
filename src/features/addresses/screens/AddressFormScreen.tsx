import React, { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';

import { FormScrollView, KeyboardAvoider, Screen, ScreenHeader } from '../../../components/layout';
import { AppText, Button, LocatingOverlay, showDialog, TextField } from '../../../components/ui';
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
import { labelForKind, labelKind, type AddressKind } from '../addressLabels';
import { AddressLabelPicker } from '../components/AddressLabelPicker';
import { locateAddress } from '../locateAddress';
import { t } from '../../../i18n/setup';

type TextKey = Exclude<keyof DeliveryAddress, 'id' | 'label' | 'latitude' | 'longitude' | 'isDefault'>;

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
        label: '',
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
  // The label is picked (Home, Work, Apartment) or typed (Other); the first
  // address starts as Home.
  const [kind, setKind] = useState<AddressKind | null>(() =>
    existing ? labelKind(existing.label) : addresses.length === 0 ? 'home' : null,
  );
  const [otherName, setOtherName] = useState(() =>
    existing && labelKind(existing.label) === 'other' ? existing.label : '',
  );
  const [error, setError] = useState<AddressError | null>(null);
  const [locating, setLocating] = useState(false);

  // Save stays off until the street and a valid phone are in, as the web's.
  const canSave = validateAddress(draft).ok && !locating;

  const set = (key: TextKey) => (value: string) => setDraft(current => ({ ...current, [key]: value }));

  const useMyLocation = useCallback(async () => {
    setLocating(true);
    const result = await locateAddress();
    setLocating(false);
    if (result === 'denied') {
      showDialog(t('app.addresses.locationOff'), t('app.addresses.locationOffMessage'));
      return;
    }
    if (result === 'unavailable') {
      showDialog(t('app.addresses.notFound'), t('app.addresses.notFoundMessage'));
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
      showDialog(t('app.addresses.locationSaved'), t('app.addresses.noStreet'));
    }
  }, []);

  const onSave = useCallback(() => {
    const verdict = validateAddress(draft);
    if (!verdict.ok) {
      setError(verdict.error);
      return;
    }
    save({ ...draft, label: labelForKind(kind, otherName) });
    navigation.goBack();
  }, [draft, kind, otherName, save, navigation]);

  const onDelete = useCallback(() => {
    remove(draft.id);
    navigation.goBack();
  }, [draft.id, remove, navigation]);

  const fieldError = (code: AddressError[]) =>
    error && code.includes(error) ? ADDRESS_ERROR_TEXT[error] : undefined;

  return (
    <Screen edges={['top']}>
      <ScreenHeader title={existing ? t('app.addresses.editTitle') : t('app.addresses.newTitle')} />

      <KeyboardAvoider>
      <View style={styles.flex}>
      <FormScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        <Button
          label={locating ? t('app.addresses.finding') : t('app.addresses.useLocation')}
          variant="secondary"
          disabled={locating}
          onPress={useMyLocation}
        />

        <AddressLabelPicker
          kind={kind}
          otherName={otherName}
          onKindChange={setKind}
          onOtherNameChange={setOtherName}
        />
        <TextField
          label={t('app.addresses.street')}
          value={draft.addressLine1}
          onChangeText={set('addressLine1')}
          error={fieldError(['address-missing'])}
        />
        <TextField label={t('app.addresses.area')} value={draft.addressLine2} onChangeText={set('addressLine2')} />
        <View style={styles.row}>
          <TextField label={t('checkout.city')} value={draft.city} onChangeText={set('city')} containerStyle={styles.half} />
          <TextField
            label={t('app.addresses.postcode')}
            value={draft.postalCode}
            onChangeText={set('postalCode')}
            containerStyle={styles.half}
          />
        </View>
        <TextField label={t('app.addresses.name')} value={draft.recipientName} onChangeText={set('recipientName')} />
        <TextField
          label={t('checkout.phone')}
          placeholder="+356 7912 3456"
          keyboardType="phone-pad"
          value={draft.recipientPhone}
          onChangeText={set('recipientPhone')}
          error={fieldError(['phone-missing', 'phone-invalid'])}
          hint={t('app.addresses.phoneHint')}
        />
        <TextField
          label={t('app.addresses.notes')}
          placeholder={t('app.addresses.notesPlaceholder')}
          value={draft.notes}
          onChangeText={set('notes')}
        />

        {existing ? (
          <Button label={t('app.addresses.delete')} variant="ghost" onPress={onDelete} />
        ) : null}
        {draft.latitude !== null ? (
          <AppText variant="caption" color="textMuted">
            {t('app.addresses.savedWithLocation')}
          </AppText>
        ) : null}
      </FormScrollView>
      {locating ? <LocatingOverlay label={t('app.addresses.finding')} /> : null}
      </View>

      <View style={[styles.footer, { paddingBottom: footerInset }]}>
        <Button label={t('app.addresses.save')} onPress={onSave} disabled={!canSave} />
      </View>
      </KeyboardAvoider>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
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
