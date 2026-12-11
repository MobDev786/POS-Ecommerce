import React, { useCallback, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Linking, Modal, Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';

import { FormScrollView, KeyboardAvoider, Screen, ScreenHeader } from '../../../components/layout';
import { AppText, Button, Icon, LocatingOverlay, TextField, type IconName } from '../../../components/ui';
import { useFooterInset } from '../../../hooks/useFooterInset';
import type { RootStackParamList } from '../../../navigation/types';
import { colors, radii, SCREEN_GUTTER, shadows, spacing } from '../../../theme';
import { useAddressBook } from '../addressBook';
import { addressSummary, type DeliveryAddress } from '../addressRules';
import { confirmDeleteAddress } from '../confirmDeleteAddress';
import { addressLabelText, labelForKind, labelIcon, labelKind, type AddressKind } from '../addressLabels';
import { AddressLabelPicker } from '../components/AddressLabelPicker';
import { LocateCard } from '../components/LocateCard';
import { locateAddress, locateCardState, type LocateFailure, type LookupResult } from '../locateAddress';
import { t } from '../../../i18n/setup';
import { addressSchema, formErrors } from '../../../utils/validationSchema';

type TextKey = Exclude<keyof DeliveryAddress, 'id' | 'label' | 'latitude' | 'longitude' | 'isDefault'>;

/** The fields the address schema checks. */
type CheckedField = 'addressLine1';

/** What "Use my location" has to tell the customer, shown under the button as the web shows it. */
type LocateNotice = { tone: 'error' | 'info'; text: string; openSettings?: boolean };

const NOTICES: Record<LocateFailure | Exclude<LookupResult, 'ok'>, () => LocateNotice> = {
  denied: () => ({ tone: 'error', text: t('app.addresses.gps.denied') }),
  blocked: () => ({ tone: 'error', text: t('app.addresses.gps.denied'), openSettings: true }),
  off: () => ({ tone: 'error', text: t('checkout.gps.unavailable') }),
  timeout: () => ({ tone: 'error', text: t('checkout.gps.timeout') }),
  imprecise: () => ({ tone: 'error', text: t('app.addresses.gps.imprecise'), openSettings: true }),
  'no-street': () => ({ tone: 'info', text: t('app.addresses.gps.addStreet') }),
  failed: () => ({ tone: 'info', text: t('checkout.gps.lookupFailed') }),
};

/**
 * Add or edit a delivery address: only the place. The name and number the
 * rider uses come from the account when the order is placed.
 */
export function AddressFormScreen() {
  const navigation = useNavigation();
  const footerInset = useFooterInset();
  const { params } = useRoute<RouteProp<RootStackParamList, 'AddressForm'>>();
  const { addresses, save, remove } = useAddressBook();

  const existing = addresses.find(address => address.id === params.id);
  const [draft, setDraft] = useState<DeliveryAddress>(
    () =>
      existing ?? {
        id: `a_${Date.now()}`,
        label: '',
        // Empty: the account's name and number are used when ordering.
        recipientName: '',
        recipientPhone: '',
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
  // A field's problem shows once the customer has left it, never mid-typing.
  const [touched, setTouched] = useState<Partial<Record<CheckedField, boolean>>>({});
  const [locating, setLocating] = useState(false);
  const [notice, setNotice] = useState<LocateNotice | null>(null);

  // Save stays off until the street is in. The form checks only what it
  // shows; a number saved with an older address is checked on save.
  const errors = formErrors(addressSchema, draft);
  const canSave = !errors.addressLine1 && !locating;
  const fieldError = (field: CheckedField) => (touched[field] ? errors[field] : undefined);
  const leave = (field: CheckedField) => () => setTouched(current => ({ ...current, [field]: true }));

  const set = (key: TextKey) => (value: string) => setDraft(current => ({ ...current, [key]: value }));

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
    if (errors.addressLine1) {
      setTouched({ addressLine1: true });
      return;
    }
    // A number the form cannot show is not left to block an order: without
    // it, the account's number is used.
    const recipientPhone = errors.recipientPhone ? '' : draft.recipientPhone;
    save({ ...draft, recipientPhone, label: labelForKind(kind, otherName) });
    navigation.goBack();
  }, [draft, errors, kind, otherName, save, navigation]);

  const onDelete = useCallback(() => {
    confirmDeleteAddress(draft, () => {
      remove(draft.id);
      navigation.goBack();
    });
  }, [draft, remove, navigation]);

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
