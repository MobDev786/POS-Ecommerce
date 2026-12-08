import React, { useCallback, useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { useFooterInset } from '../../../hooks/useFooterInset';

import { Screen, ScreenHeader } from '../../../components/layout';
import { AppText, Button, Checkbox, Chip, Icon, TextField } from '../../../components/ui';
import { colors, radii, SCREEN_GUTTER, spacing, textVariants, surfaces } from '../../../theme';
import { formatCountdown, formatReservationDate, formatTime } from '../../../utils';
import { useForm } from '../../../hooks/useForm';
import { phoneNumber, required } from '../../../utils/validation';
import { useAppSelector } from '../../../store/hooks';
import { selectUser } from '../../auth/authSlice';
import type { SeatingKind } from '../../../types';
import type { RootStackParamList } from '../../../navigation/types';
import { useCreateReservationMutation } from '../api/reservationsApi';
import { t } from '../../../i18n/setup';

type Navigation = NativeStackNavigationProp<RootStackParamList>;

const OCCASIONS = ['Birthday', 'Anniversary', 'Date night', 'Business meal', 'Celebration', 'Other'];

/** The web's seating keys; names are read in the current language. */
const SEATING_KEY: Record<SeatingKind, string> = {
  standard: 'reservationPage.seating.indoor.label',
  outdoor: 'reservationPage.seating.outdoor.label',
  high_top: 'reservationPage.seating.booth.label',
  counter: 'reservationPage.seating.window.label',
};

/** How long the restaurant holds the table while the form is filled in. */
const HOLD_SECONDS = 5 * 60;

type DetailsValues = {
  fullName: string;
  phone: string;
};

const schema = {
  fullName: required('app.form.fullNameRequired'),
  phone: phoneNumber,
};

export function ReservationDetailsScreen() {
  const navigation = useNavigation<Navigation>();
  const footerInset = useFooterInset();
  const { params } = useRoute<RouteProp<RootStackParamList, 'ReservationDetails'>>();
  const user = useAppSelector(selectUser);

  const [createReservation, { isLoading, error }] = useCreateReservationMutation();
  const [occasion, setOccasion] = useState<string>();
  const [specialRequest, setSpecialRequest] = useState('');
  const [wantsTextUpdates, setWantsTextUpdates] = useState(true);
  const [wantsRestaurantNews, setWantsRestaurantNews] = useState(false);
  const [wantsDiningNews, setWantsDiningNews] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(HOLD_SECONDS);

  // The hold is real information, so the countdown has to keep running even
  // while the user is typing.
  useEffect(() => {
    const timer = setInterval(() => setSecondsLeft(current => Math.max(current - 1, 0)), 1000);
    return () => clearInterval(timer);
  }, []);

  const submit = useCallback(
    async (values: DetailsValues) => {
      const reservation = await createReservation({
        merchantId: params.merchantId,
        date: params.date,
        time: params.time,
        guests: params.guests,
        seating: params.seating,
        fullName: values.fullName,
        phone: values.phone,
        occasion,
        specialRequest: specialRequest.trim() || undefined,
        wantsTextUpdates,
      }).unwrap();

      navigation.replace('ReservationConfirmed', {
        reservationNumber: reservation.reference,
        merchantId: params.merchantId,
        merchantName: reservation.merchantName,
        date: reservation.date,
        time: reservation.time,
        guests: reservation.guests,
        seatingName: t(SEATING_KEY[reservation.seating]),
      });
    },
    [
      createReservation,
      params,
      occasion,
      specialRequest,
      wantsTextUpdates,
      navigation,
    ],
  );

  const form = useForm<DetailsValues>({
    initialValues: {
      fullName: user ? `${user.firstName} ${user.lastName}` : '',
      phone: user?.phone ?? '',
    },
    schema,
    onSubmit: submit,
  });

  const hasExpired = secondsLeft === 0;

  return (
    <Screen edges={['top']}>
      <ScreenHeader title={t('reservationPage.details.reservationDetails')} subtitle="Burger O'Clock Valletta" bordered />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.select({ ios: 'padding', default: undefined })}>
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          <View style={[styles.hold, hasExpired && styles.holdExpired]}>
            <Icon
              name="clock"
              size={18}
              color={hasExpired ? colors.danger : colors.accentPressed}
            />
            <AppText variant="captionStrong" style={styles.holdCopy}>
              {hasExpired
                ? t('app.reservations.holdExpired')
                : `${t('reservationPage.details.almostDone')} ${t('reservationPage.details.holdFor')}`}
            </AppText>
            {!hasExpired ? (
              <AppText variant="price">{formatCountdown(secondsLeft)}</AppText>
            ) : null}
          </View>

          <View style={styles.summary}>
            <SummaryItem icon="calendar" label={formatReservationDate(params.date)} />
            <SummaryItem icon="clock" label={formatTime(params.time)} />
            <SummaryItem icon="user" label={`${params.guests} · ${t('reservationPage.seating.indoor.label')}`} />
          </View>

          <View style={styles.intro}>
            <AppText variant="eyebrow" color="textAccent">
              {t('signupFlow.stepOf', { step: 2, total: 2 })}
            </AppText>
            <AppText variant="display">{t('reservationPage.details.bookingAs')}</AppText>
          </View>

          <TextField
            label={t('checkout.fullName')}
            icon="user"
            placeholder="Sara Borg"
            autoComplete="name"
            {...form.fieldProps('fullName')}
          />

          <TextField
            label={t('reservationPage.details.mobileNumber')}
            icon="phone"
            placeholder="+356 9931 8386"
            keyboardType="phone-pad"
            autoComplete="tel"
            {...form.fieldProps('phone')}
          />

          <View style={styles.block}>
            <AppText variant="captionStrong" color="primaryMuted">
              {t('reservationPage.details.occasion')}{' '}
              <AppText variant="caption" color="textMuted">{t('app.reservations.optional')}</AppText>
            </AppText>
            <View style={styles.occasions}>
              {OCCASIONS.map(option => (
                <Chip
                  key={option}
                  label={t(`reservationPage.occasions.${OCCASIONS.indexOf(option)}`)}
                  selected={occasion === option}
                  onPress={() => setOccasion(current => (current === option ? undefined : option))}
                />
              ))}
            </View>
          </View>

          <View style={styles.block}>
            <AppText variant="captionStrong" color="primaryMuted">
              {t('reservationPage.details.specialRequest')}
            </AppText>
            <TextInput
              style={styles.textArea}
              placeholder={t('app.reservations.requestPlaceholder')}
              placeholderTextColor={colors.textSubtle}
              multiline
              numberOfLines={4}
              textAlignVertical="top"
              value={specialRequest}
              onChangeText={setSpecialRequest}
              accessibilityLabel={t('reservationPage.details.specialRequest')}
            />
          </View>

          <View style={styles.consents}>
            <Checkbox
              checked={wantsRestaurantNews}
              onChange={setWantsRestaurantNews}
              accessibilityLabel={t('app.reservations.subscribeRestaurant')}>
              <AppText variant="body" color="textMuted">
                {t('app.reservations.subscribeRestaurant')}
              </AppText>
            </Checkbox>
            <Checkbox
              checked={wantsDiningNews}
              onChange={setWantsDiningNews}
              accessibilityLabel={t('app.reservations.subscribePlatform')}>
              <AppText variant="body" color="textMuted">
                {t('app.reservations.subscribePlatform')}
              </AppText>
            </Checkbox>
            <Checkbox
              checked={wantsTextUpdates}
              onChange={setWantsTextUpdates}
              accessibilityLabel={t('app.reservations.smsUpdates')}>
              <AppText variant="body" color="textMuted">
                {t('app.reservations.smsUpdates')}
              </AppText>
            </Checkbox>
          </View>

          {error ? (
            <AppText variant="caption" color="danger">
              {'message' in error ? String(error.message) : t('app.reservations.failed')}
            </AppText>
          ) : null}
        </ScrollView>

        <View style={[styles.footer, { paddingBottom: footerInset }]}>
          <Button
            label={hasExpired ? t('app.reservations.chooseAnother') : t('reservationPage.details.complete')}
            loading={isLoading}
            onPress={hasExpired ? navigation.goBack : form.handleSubmit}
          />
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

function SummaryItem({ icon, label }: { icon: 'calendar' | 'clock' | 'user'; label: string }) {
  return (
    <View style={styles.summaryItem}>
      <Icon name={icon} size={16} color={colors.accentPressed} />
      <AppText variant="captionStrong" numberOfLines={1}>
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: SCREEN_GUTTER, paddingBottom: spacing.huge, gap: spacing.lg },

  hold: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radii.lg,
    backgroundColor: colors.accentSoft,
  },
  holdExpired: { backgroundColor: colors.dangerSurface },
  holdCopy: { flex: 1 },

  summary: {
    flexDirection: 'row',
    gap: spacing.md,
    padding: spacing.md,
    ...surfaces.card,
  },
  summaryItem: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.xs },

  intro: { gap: spacing.xxs, marginTop: spacing.sm },
  block: { gap: spacing.sm },
  occasions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },

  textArea: {
    minHeight: 110,
    padding: spacing.lg,
    color: colors.text,
    ...textVariants.body,
    ...surfaces.outlined,
  },

  consents: { gap: spacing.lg, marginTop: spacing.sm },

  footer: {
    paddingHorizontal: SCREEN_GUTTER,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.divider,
    backgroundColor: colors.surface,
  },
});
