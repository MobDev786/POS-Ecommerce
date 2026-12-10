import React, { useCallback, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Linking, Modal, Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';

import { FormScrollView, KeyboardAvoider, Screen, ScreenHeader } from '../../../components/layout';
import { AppText, Button, Icon, LocatingOverlay, PhoneField, TextField, type IconName } from '../../../components/ui';
import { useFooterInset } from '../../../hooks/useFooterInset';
import type { RootStackParamList } from '../../../navigation/types';
import { useAppSelector } from '../../../store/hooks';
import { colors, radii, SCREEN_GUTTER, shadows, spacing } from '../../../theme';
import { useAddressBook } from '../addressBook';
import { addressSummary, validateAddress, type DeliveryAddress } from '../addressRules';
import { addressLabelText, labelForKind, labelIcon, labelKind, type AddressKind } from '../addressLabels';
import { AddressLabelPicker } from '../components/AddressLabelPicker';
import { LocateCard } from '../components/LocateCard';
import { locateAddress, locateCardState, type LocateFailure, type LookupResult } from '../locateAddress';
import { t } from '../../../i18n/setup';
import { joinPhone, splitPhone, type PhoneCountry } from '../../../utils/phone';
import { addressSchema, formErrors } from '../../../utils/validationSchema';

type TextKey = Exclude<keyof DeliveryAddress, 'id' | 'label' | 'latitude' | 'longitude' | 'isDefault'>;

/** The fields the address schema checks. */
type CheckedField = 'addressLine1' | 'recipientPhone';

/** What "Use my location" has to tell the customer, shown under the button as the web shows it. */
type LocateNotice = { tone: 'error' | 'info'; text: string; openSettings?: boolean };

const NOTICES: Record<LocateFailure | Exclude<LookupResult, 'ok'>, () => LocateNotice> = {
  denied: () => ({ tone: 'error', text: t('app.addresses.gps.denied') }),
  blocked: () => ({ tone: 'error', text: t('app.addresses.gps.denied'), openSettings: true }),
  off: () => ({ tone: 'error', text: t('checkout.gps.unavailable') }),
  timeout: () => ({ tone: 'error', text: t('checkout.gps.timeout') }),
  'no-street': () => ({ tone: 'info', text: t('app.addresses.gps.addStreet') }),
  failed: () => ({ tone: 'info', text: t('checkout.gps.lookupFailed') }),
};

/**
 * Add or edit a delivery address. A guest gives only the place: the name and
 * number come from the account they sign in with before ordering. A signed-in
 * customer may give the rider another name and number; left empty, the
 * account's are used.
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
  // The phone as the field shows it: a country and the digits after its code.
  const [phone, setPhone] = useState(() => splitPhone(draft.recipientPhone));
  // A field's problem shows once the customer has left it, never mid-typing.
  const [touched, setTouched] = useState<Partial<Record<CheckedField, boolean>>>({});
  const [locating, setLocating] = useState(false);
  const [notice, setNotice] = useState<LocateNotice | null>(null);

  // Save stays off until the street is in and any phone given is valid.
  const canSave = validateAddress(draft).ok && !locating;
  const errors = formErrors(addressSchema, draft);
  const fieldError = (field: CheckedField) => (touched[field] ? errors[field] : undefined);
  const leave = (field: CheckedField) => () => setTouched(current => ({ ...current, [field]: true }));

  const set = (key: TextKey) => (value: string) => setDraft(current => ({ ...current, [key]: value }));

  const changePhone = (country: PhoneCountry, local: string) => {
    setPhone({ country, local });
    setDraft(current => ({ ...current, recipientPhone: joinPhone(country.code, local) }));
  };

  const useMyLocation = useCallback(async () => {
    setNotice(null);
    setLocating(true);
    try {
      // The coordinates go into the draft first, so a failed street lookup
      // still leaves them to be saved with whatever is typed.
      const result = await locateAddress(undefined, ({ latitude, longitude }) =>
        setDraft(current => ({ ...current, latitude, longitude })),
      );
      const next =
        typeof result === 'string' ? NOTICES[result]() : result.lookup === 'ok' ? null : NOTICES[result.lookup]();
      if (typeof result !== 'string' && result.fields) {
        // Only what the lookup found; the rest keeps what was typed.
        const found = Object.fromEntries(Object.entries(result.fields).filter(([, value]) => value));
        setDraft(current => ({ ...current, ...found }));
      }
      if (next) {
        setNotice(next);
        AccessibilityInfo.announceForAccessibility(next.text);
      }
    } finally {
      setLocating(false);
    }
  }, []);

  const onSave = useCallback(() => {
    if (!validateAddress(draft).ok) {
      setTouched({ addressLine1: true, recipientPhone: true });
      return;
    }
    save({ ...draft, label: labelForKind(kind, otherName) });
    navigation.goBack();
  }, [draft, kind, otherName, save, navigation]);

  const onDelete = useCallback(() => {
    remove(draft.id);
    navigation.goBack();
  }, [draft.id, remove, navigation]);

  const label = labelForKind(kind, otherName);
  const summary = addressSummary(draft);

  return (
    <Screen edges={['top']}>
      <ScreenHeader title={existing ? t('app.addresses.editTitle') : t('app.addresses.newTitle')} />

      <KeyboardAvoider>
      <View style={styles.flex}>
      <FormScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        <LocateCard state={locateCardState(locating, draft.latitude)} onPress={useMyLocation} />
        {notice ? (
          <View
            accessibilityLiveRegion="polite"
            style={[styles.notice, notice.tone === 'error' ? styles.noticeError : styles.noticeInfo]}>
            <View style={styles.noticeRow}>
              <Icon name="pin" size={18} color={notice.tone === 'error' ? colors.danger : colors.accentPressed} />
              <AppText variant="caption" color={notice.tone === 'error' ? 'danger' : 'text'} style={styles.flex}>
                {notice.text}
              </AppText>
            </View>
            {notice.openSettings ? (
              <Button
                label={t('app.dineIn.openSettings')}
                variant="secondary"
                size="sm"
                onPress={() => Linking.openSettings()}
              />
            ) : null}
          </View>
        ) : null}

        <FormSection icon={labelIcon(kind)} title={t('app.addresses.label')}>
          <AddressLabelPicker
            kind={kind}
            otherName={otherName}
            onKindChange={setKind}
            onOtherNameChange={setOtherName}
          />
        </FormSection>

        <FormSection icon="pin" title={t('checkout.deliveryDetails')}>
          <TextField
            label={t('app.addresses.street')}
            icon="pin"
            value={draft.addressLine1}
            onChangeText={set('addressLine1')}
            onBlur={leave('addressLine1')}
            error={fieldError('addressLine1')}
            autoCapitalize="words"
          />
          <TextField
            label={t('app.addresses.area')}
            icon="building"
            value={draft.addressLine2}
            onChangeText={set('addressLine2')}
            autoCapitalize="words"
          />
          <View style={styles.row}>
            <TextField
              label={t('checkout.city')}
              value={draft.city}
              onChangeText={set('city')}
              autoCapitalize="words"
              containerStyle={styles.half}
            />
            <TextField
              label={t('app.addresses.postcode')}
              value={draft.postalCode}
              onChangeText={set('postalCode')}
              autoCapitalize="characters"
              containerStyle={styles.half}
            />
          </View>
        </FormSection>

        <FormSection icon="user" title={t('restaurantPage.contact')}>
          {user ? (
            <>
              <TextField
                label={t('app.addresses.name')}
                icon="user"
                value={draft.recipientName}
                onChangeText={set('recipientName')}
                autoCapitalize="words"
              />
              <PhoneField
                label={t('checkout.phone')}
                placeholder="7912 3456"
                country={phone.country}
                onCountryChange={country => changePhone(country, phone.local)}
                value={phone.local}
                onChangeText={local => changePhone(phone.country, local)}
                onBlur={leave('recipientPhone')}
                error={fieldError('recipientPhone')}
                hint={t('app.addresses.phoneOptionalHint')}
              />
            </>
          ) : (
            <View style={styles.guestNote}>
              <View style={styles.guestIcon}>
                <Icon name="shield" size={18} color={colors.primaryMuted} />
              </View>
              <AppText variant="caption" color="textMuted" style={styles.flex}>
                {t('app.addresses.guestContactNote')}
              </AppText>
            </View>
          )}
        </FormSection>

        <FormSection icon="bike" title={t('checkout.deliveryInstructions')}>
          <TextField
            accessibilityLabel={t('app.addresses.notes')}
            placeholder={t('checkout.instructionsPlaceholder')}
            value={draft.notes}
            icon="bell"
            onChangeText={set('notes')}
            multiline
            maxLength={250}
          />
        </FormSection>

        {existing ? (
          <Pressable
            accessibilityRole="button"
            onPress={onDelete}
            style={({ pressed }) => [styles.delete, pressed && styles.deletePressed]}>
            <AppText variant="bodyStrong" color="danger">
              {t('app.addresses.delete')}
            </AppText>
          </Pressable>
        ) : null}
      </FormScrollView>
      </View>

      <View style={[styles.footer, { paddingBottom: footerInset }]}>
        {summary ? (
          <Animated.View entering={FadeInDown.duration(220)} exiting={FadeOutDown.duration(160)} style={styles.preview}>
            <View style={styles.previewIcon}>
              <Icon name={labelIcon(labelKind(label))} filled size={16} color={colors.textInverse} />
            </View>
            <View style={styles.flex}>
              <AppText variant="captionStrong" numberOfLines={1}>
                {addressLabelText(label)}
              </AppText>
              <AppText variant="caption" color="textMuted" numberOfLines={1}>
                {summary}
              </AppText>
            </View>
            {draft.latitude !== null ? <Icon name="check" size={18} color={colors.success} /> : null}
          </Animated.View>
        ) : null}
        <Button label={t('app.addresses.save')} onPress={onSave} disabled={!canSave} />
      </View>
      </KeyboardAvoider>

      {/* Over the whole screen, header and Save included, until the answer is in. */}
      <Modal visible={locating} transparent animationType="none" statusBarTranslucent navigationBarTranslucent>
        <LocatingOverlay label={t('app.addresses.finding')} />
      </Modal>
    </Screen>
  );
}

/** A titled white card that groups the fields about one thing. */
function FormSection({ icon, title, children }: { icon: IconName; title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead} accessibilityRole="header">
        <Icon name={icon} size={14} color={colors.textAccent} />
        <AppText variant="eyebrow" color="textMuted">
          {title}
        </AppText>
      </View>
      <View style={styles.sectionCard}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: SCREEN_GUTTER, gap: spacing.xl, paddingBottom: spacing.huge },
  row: { flexDirection: 'row', gap: spacing.md },
  half: { flex: 1 },
  notice: { gap: spacing.md, padding: spacing.md, borderRadius: radii.lg, marginTop: -spacing.sm },
  noticeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  noticeError: { backgroundColor: colors.dangerSurface },
  noticeInfo: { backgroundColor: colors.accentSurface },
  section: { gap: spacing.sm },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginLeft: spacing.xxs },
  sectionCard: {
    gap: spacing.lg,
    padding: spacing.lg,
    borderRadius: radii.xl,
    backgroundColor: colors.surface,
    ...shadows.subtle,
  },
  guestNote: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  guestIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceMuted,
  },
  delete: {
    alignItems: 'center',
    paddingVertical: spacing.md,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.dangerSurface,
    backgroundColor: colors.surface,
  },
  deletePressed: { backgroundColor: colors.dangerSurface },
  footer: {
    gap: spacing.md,
    paddingHorizontal: SCREEN_GUTTER,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.divider,
    backgroundColor: colors.surface,
  },
  preview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.sm,
    paddingRight: spacing.md,
    borderRadius: radii.lg,
    backgroundColor: colors.surfaceMuted,
  },
  previewIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accent,
  },
});
