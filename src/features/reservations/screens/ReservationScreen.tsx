import React, { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useFocusEffect, useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { FormScrollView, KeyboardAvoider, Screen, ScreenHeader } from '../../../components/layout';
import { AppText, Button, Chip, EmptyState, Icon, QuantityStepper, TextField } from '../../../components/ui';
import { useFooterInset } from '../../../hooks/useFooterInset';
import { t } from '../../../i18n/setup';
import type { RootStackParamList } from '../../../navigation/types';
import type { MerchantId } from '../../../types';
import { useAppDispatch, useAppSelector } from '../../../store/hooks';
import { colors, radii, SCREEN_GUTTER, spacing, surfaces } from '../../../theme';
import { formatReservationDate } from '../../../utils';
import { selectUser } from '../../auth/authSlice';
import { canReserve, holdClock, HOLD_SECONDS, retriesAvailability, submitReservation } from '../bookingFlow';
import { MonthCalendar } from '../components/MonthCalendar';
import {
  busyTables,
  chooseTable,
  EMAIL_FIELD_ID,
  isDateOpen,
  isoDate,
  isSlotBooked,
  SLOT_PERIODS,
  slotPeriod,
  slotsForDate,
  validateDetails,
  weekRange,
  type DetailsError,
  type ReservationField,
} from '../reservationRules';
import {
  answerSeen,
  reservationSent,
  selectReservationAnswer,
  selectWaitingReservations,
  type PendingReservation,
} from '../reservationsSlice';
import { watchBookings } from '../reservationHubs';
import { answerFeedback } from '../reservationWatch';
import { useAccessToken, useHold, useReservationSetup, useWeekBookings, type ReservationSetup } from '../useReservationBooking';

type Navigation = NativeStackNavigationProp<RootStackParamList>;

const MIN_GUESTS = 1;
const MAX_GUESTS = 12;
/** The web's occasions; the English word is what the restaurant reads in the notes. */
const OCCASIONS = ['Birthday', 'Anniversary', 'Date night', 'Business meal', 'Celebration', 'Other'] as const;

const ERROR_KEYS: Record<DetailsError, string> = {
  nameShort: 'app.form.fullNameRequired',
  phoneShort: 'app.form.phoneInvalid',
  emailInvalid: 'support.errors.email',
  required: 'app.reservations.required',
};

/**
 * Booking a table, as the web storefront does it: party size, a date the
 * restaurant is open, a time with a table free, then the details while the
 * table is held for five minutes.
 */
export function ReservationScreen() {
  const navigation = useNavigation<Navigation>();
  const { params } = useRoute<RouteProp<RootStackParamList, 'Reservation'>>();
  const { state, reload } = useReservationSetup(params.merchantId);
  const goHome = useCallback(() => navigation.navigate('Main', { screen: 'HomeTab' }), [navigation]);

  return (
    <Screen edges={['top']}>
      <ScreenHeader
        title={t('restaurantPage.bookTable')}
        subtitle={state.status === 'ready' ? state.setup.restaurantName : undefined}
        bordered
      />
      {state.status === 'loading' ? (
        <View style={styles.centre}>
          <ActivityIndicator color={colors.accent} />
          <AppText variant="h3" align="center">
            {t('app.reservations.loadingTitle')}
          </AppText>
        </View>
      ) : state.status === 'notFound' ? (
        <EmptyState
          icon="store"
          title={t('headings.reservation.notFound')}
          actionLabel={t('errors.goHome')}
          onAction={goHome}
        />
      ) : state.status === 'error' ? (
        <View style={styles.centre}>
          <EmptyState
            icon="calendar"
            title={t('reservationPage.errorTitle')}
            body={state.messageKey ? t(state.messageKey) : state.message || t('app.errors.availabilityFailed')}
            actionLabel={t('restaurantPage.tryAgain')}
            onAction={reload}
          />
          <Button label={t('errors.goHome')} variant="ghost" fullWidth={false} onPress={goHome} />
        </View>
      ) : (
        <Booking setup={state.setup} merchantId={params.merchantId} />
      )}
    </Screen>
  );
}

function Booking({ setup, merchantId }: { setup: ReservationSetup; merchantId: MerchantId }) {
  const navigation = useNavigation<Navigation>();
  const dispatch = useAppDispatch();
  const footerInset = useFooterInset();
  const insets = useSafeAreaInsets();
  const token = useAccessToken();
  const user = useAppSelector(selectUser);
  const answer = useAppSelector(selectReservationAnswer);
  // Requests already waiting here stay in view; the form below books another.
  const allWaiting = useAppSelector(selectWaitingReservations);
  const waitingHere = useMemo(() => allWaiting.filter(waiting => waiting.merchantId === merchantId), [allWaiting, merchantId]);

  const today = new Date();
  const todayIso = isoDate(today);
  const [guests, setGuests] = useState(2);
  const [date, setDate] = useState(todayIso);
  const [month, setMonth] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1));
  const [time, setTime] = useState<string | null>(null);
  const [occasion, setOccasion] = useState('');
  const [retry, setRetry] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [problem, setProblem] = useState<{ kind: 'error' | 'rejected'; message: string } | null>(null);
  const [touched, setTouched] = useState<Record<string, boolean>>({});

  // The account fills the form; with both a name and a phone it stands in for those inputs.
  const account = useMemo(() => {
    if (!user) {
      return null;
    }
    return { name: `${user.firstName} ${user.lastName}`.trim(), phone: user.phone?.trim() ?? '', email: user.email ?? '' };
  }, [user]);
  const hideContactInputs = Boolean(account?.name && account.phone);
  const shownFields = useMemo(
    () => setup.fields.filter(field => !(hideContactInputs && (field.id === 'customer' || field.id === 'phone'))),
    [setup.fields, hideContactInputs],
  );
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      setup.fields.map(field => {
        const fromAccount =
          field.id === 'customer' ? account?.name : field.id === 'phone' ? account?.phone : field.id === EMAIL_FIELD_ID ? account?.email : '';
        return [field.id, fromAccount || field.defaultValue];
      }),
    ),
  );

  /* ---- dates, times and tables ---- */

  const isClosed = useCallback((iso: string) => !isDateOpen(setup.timings, iso), [setup.timings]);
  const slots = useMemo(() => slotsForDate(setup.timings, date, new Date()), [setup.timings, date]);
  // Someone booking here meanwhile: ask for the week's bookings again, quietly.
  const [bookedElsewhere, setBookedElsewhere] = useState(0);
  const siteHash = setup.siteHash;
  useFocusEffect(
    useCallback(
      () => watchBookings({ siteHash, onChanged: () => setBookedElsewhere(value => value + 1) }),
      [siteHash],
    ),
  );
  const bookings = useWeekBookings(setup, date, retry, bookedElsewhere);
  const current = bookings.bookings !== null && bookings.week === weekRange(date).startDate && !bookings.loading;
  const busyAt = useCallback(
    (slot: string) => busyTables(current ? bookings.bookings ?? [] : [], date, slot),
    [current, bookings.bookings, date],
  );
  const bookedAt = useCallback(
    (slot: string) => current && isSlotBooked(setup.tables, guests, busyAt(slot)),
    [current, setup.tables, guests, busyAt],
  );
  const table = time && current ? chooseTable(setup.tables, guests, busyAt(time)) : null;
  const hold = useHold(Boolean(table), `${date}|${time}|${guests}|${retry}`);

  // A time that no longer exists on the new date, or is now Booked, is let go.
  useEffect(() => {
    if (time && (!slots.includes(time) || bookedAt(time))) {
      setTime(null);
    }
  }, [time, slots, bookedAt]);

  /* ---- the restaurant said no while we waited ---- */

  useEffect(() => {
    if (answer && answer.reservation.merchantId === merchantId && answer.status === 'rejected') {
      setProblem({ kind: 'rejected', message: answer.reason });
      setRetry(value => value + 1);
      dispatch(answerSeen());
    }
  }, [answer, merchantId, dispatch]);

  /* ---- scrolling ---- */

  const scrollRef = useRef<ComponentRef<typeof ScrollView> | null>(null);
  const timesY = useRef(0);
  const detailsY = useRef<number | null>(null);
  const showDetails = time !== null;
  const scrolledFor = useRef<string | null>(null);
  const onDetailsLayout = useCallback(
    (y: number) => {
      detailsY.current = y;
      if (time && scrolledFor.current !== time) {
        scrolledFor.current = time;
        scrollRef.current?.scrollTo({ y: Math.max(0, y - spacing.md), animated: true });
      }
    },
    [time],
  );
  useEffect(() => {
    if (!showDetails) {
      scrolledFor.current = null;
    }
  }, [showDetails]);

  /* ---- reserving ---- */

  const errors = useMemo(() => validateDetails(shownFields, values), [shownFields, values]);
  const detailsValid = Object.keys(errors).length === 0;
  const reservable =
    Boolean(table) && canReserve({ detailsValid, holdStartedAt: hold.startedAt, secondsLeft: hold.secondsLeft, submitting });

  const reserve = useCallback(async () => {
    if (!table || !time || submitting) {
      return;
    }
    setSubmitting(true);
    setProblem(null);
    const outcome = await submitReservation({
      siteHash: setup.siteHash,
      token,
      table,
      merchantId,
      restaurantName: setup.restaurantName,
      now: new Date(),
      input: {
        scheduleId: setup.scheduleId,
        schedule: setup.schedule,
        fields: setup.fields,
        values,
        account,
        hideContactInputs,
        date,
        time,
        guests,
        occasion,
        storeOutletId: setup.storeOutletId,
        outletName: setup.outletName,
        durationMinutes: setup.durationMinutes,
        storeReservationName: setup.storeReservationName,
      },
    });
    setSubmitting(false);

    if (retriesAvailability(outcome.kind)) {
      setRetry(value => value + 1);
    }
    switch (outcome.kind) {
      case 'error':
        setProblem({ kind: 'error', message: outcome.message });
        return;
      case 'rejected':
        answerFeedback('rejected');
        setProblem({ kind: 'rejected', message: outcome.reason });
        return;
      case 'confirmed':
        answerFeedback('confirmed');
        navigation.replace('ReservationConfirmed', { result: outcome.result });
        return;
      case 'pending':
        dispatch(reservationSent(outcome.pending));
        navigation.navigate('ReservationPending', { id: outcome.pending.id });
    }
  }, [table, time, submitting, setup, token, merchantId, values, account, hideContactInputs, date, guests, occasion, navigation, dispatch]);

  const setValue = (id: string, value: string) => setValues(previous => ({ ...previous, [id]: value }));
  const fieldError = (field: ReservationField) =>
    touched[field.id] && errors[field.id] ? t(ERROR_KEYS[errors[field.id]]) : undefined;

  /* ---- what the details section says about the table ---- */

  let tableState: 'checking' | 'error' | 'none' | 'held' | 'expired' = 'checking';
  if (bookings.error !== null && !bookings.loading) {
    tableState = 'error';
  } else if (current && !table) {
    tableState = 'none';
  } else if (table && hold.expired) {
    tableState = 'expired';
  } else if (table && hold.startedAt !== null) {
    tableState = 'held';
  }

  const hasFooter = showDetails && tableState !== 'none';

  return (
    <KeyboardAvoider>
      <FormScrollView
        scrollRef={scrollRef}
        // With no Reserve footer yet, the times are the last thing: keep them above the system navigation bar.
        contentContainerStyle={[styles.content, !hasFooter && { paddingBottom: spacing.huge + insets.bottom }]}
        showsVerticalScrollIndicator={false}>
        {waitingHere.length > 0 ? (
          <View style={styles.block}>
            {waitingHere.map(waiting => (
              <WaitingCard
                key={waiting.id}
                reservation={waiting}
                onPress={() => navigation.navigate('ReservationPending', { id: waiting.id })}
              />
            ))}
            <AppText variant="h2" style={styles.another}>
              {t('app.reservations.bookAnother')}
            </AppText>
          </View>
        ) : null}
        <View style={styles.party}>
          <View style={styles.partyIcon}>
            <Icon name="user" size={18} color={colors.accentPressed} />
          </View>
          <View style={styles.flex}>
            <AppText variant="caption" color="textMuted">
              {t('reservationPage.partySize')}
            </AppText>
            <AppText variant="bodyStrong">{t('app.reservations.guestCount', { count: guests })}</AppText>
          </View>
          <QuantityStepper
            quantity={guests}
            min={MIN_GUESTS}
            max={MAX_GUESTS}
            onIncrement={() => setGuests(value => Math.min(MAX_GUESTS, value + 1))}
            onDecrement={() => setGuests(value => Math.max(MIN_GUESTS, value - 1))}
          />
        </View>

        <View style={styles.block}>
          <AppText variant="h2">{t('reservationPage.selectDate')}</AppText>
          <MonthCalendar
            value={date}
            onChange={setDate}
            month={month}
            onChangeMonth={setMonth}
            minDate={today}
            isClosed={isClosed}
          />
        </View>

        <View style={styles.block} onLayout={event => (timesY.current = event.nativeEvent.layout.y)}>
          <View style={styles.blockHeader}>
            <AppText variant="h2">{t('reservationPage.pickTime')}</AppText>
            <AppText variant="caption" color="textMuted">
              {formatReservationDate(date)}
            </AppText>
          </View>
          {slots.length === 0 ? (
            <AppText variant="body" color="textMuted">
              {t('app.reservations.noTimes')}
            </AppText>
          ) : (
            SLOT_PERIODS.map(period => {
              const inPeriod = slots.filter(slot => slotPeriod(slot) === period);
              if (!inPeriod.length) {
                return null;
              }
              const free = inPeriod.filter(slot => !bookedAt(slot)).length;
              return (
                <View key={period} style={styles.period}>
                  <AppText variant="captionStrong" color="primaryMuted">
                    {t(`app.reservations.period.${period}`)} · {t('app.reservations.freeCount', { count: free })}
                  </AppText>
                  <View style={styles.slots}>
                    {inPeriod.map(slot => {
                      const booked = bookedAt(slot);
                      const selected = slot === time;
                      return (
                        <Pressable
                          key={slot}
                          accessibilityRole="button"
                          accessibilityLabel={booked ? `${slot}, ${t('app.reservations.booked')}` : slot}
                          accessibilityState={{ selected, disabled: booked }}
                          disabled={booked}
                          onPress={() => {
                            setProblem(null);
                            setTime(slot);
                          }}
                          style={[styles.slot, selected && styles.slotSelected, booked && styles.slotBooked]}>
                          <AppText
                            variant="captionStrong"
                            color={selected ? 'textInverse' : booked ? 'textSubtle' : 'text'}
                            style={booked ? styles.strike : undefined}>
                            {slot}
                          </AppText>
                          {booked ? (
                            <AppText variant="label" color="textSubtle">
                              {t('app.reservations.booked')}
                            </AppText>
                          ) : null}
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              );
            })
          )}
        </View>

        {showDetails && time ? (
          <View style={styles.block} onLayout={event => onDetailsLayout(event.nativeEvent.layout.y)}>
            <AppText variant="h2">{t('reservationPage.details.reservationDetails')}</AppText>

            <View style={styles.summary}>
              <SummaryItem icon="calendar" label={formatReservationDate(date)} />
              <SummaryItem icon="clock" label={time} />
              <SummaryItem icon="user" label={String(guests)} />
              <Pressable
                accessibilityRole="button"
                onPress={() => scrollRef.current?.scrollTo({ y: Math.max(0, timesY.current - spacing.md), animated: true })}
                hitSlop={8}>
                <AppText variant="captionStrong" color="textAccent">
                  {t('reservationPage.change')}
                </AppText>
              </Pressable>
            </View>

            <HoldRow state={tableState} secondsLeft={hold.secondsLeft} guests={guests} message={bookings.error} onRetry={() => setRetry(value => value + 1)} />

            {tableState === 'none' ? null : (
              <>
                {account && hideContactInputs ? (
                  <View style={styles.bookingAs}>
                    <Icon name="user" size={16} color={colors.accentPressed} />
                    <AppText variant="captionStrong" style={styles.flex} numberOfLines={2}>
                      {`${t('reservationPage.details.bookingAs')} ${[account.name, account.phone].filter(Boolean).join(' · ')}`}
                    </AppText>
                  </View>
                ) : null}

                {shownFields.map(field => (
                  <DetailField
                    key={field.id}
                    field={field}
                    value={values[field.id] ?? ''}
                    error={fieldError(field)}
                    onChange={value => setValue(field.id, value)}
                    onBlur={() => setTouched(previous => ({ ...previous, [field.id]: true }))}
                  />
                ))}

                <View style={styles.fieldBlock}>
                  <AppText variant="captionStrong" color="primaryMuted">
                    {t('reservationPage.details.occasion')}{' '}
                    <AppText variant="caption" color="textMuted">
                      {t('app.reservations.optional')}
                    </AppText>
                  </AppText>
                  <View style={styles.chips}>
                    {OCCASIONS.map((option, index) => (
                      <Chip
                        key={option}
                        label={t(`reservationPage.occasions.${index}`)}
                        selected={occasion === option}
                        onPress={() => setOccasion(previous => (previous === option ? '' : option))}
                      />
                    ))}
                  </View>
                </View>
              </>
            )}

            {problem ? <ProblemBox problem={problem} /> : null}
          </View>
        ) : problem ? (
          <ProblemBox problem={problem} />
        ) : null}
      </FormScrollView>

      {hasFooter ? (
        <View style={[styles.footer, { paddingBottom: footerInset }]}>
          <Button label={t('reservationPage.reserveAt', { name: setup.restaurantName })} loading={submitting} disabled={!reservable} onPress={reserve} />
        </View>
      ) : null}
    </KeyboardAvoider>
  );
}

function HoldRow({
  state,
  secondsLeft,
  guests,
  message,
  onRetry,
}: {
  state: 'checking' | 'error' | 'none' | 'held' | 'expired';
  secondsLeft: number;
  guests: number;
  message: string | null;
  onRetry: () => void;
}) {
  if (state === 'checking') {
    return (
      <View style={styles.hold}>
        <ActivityIndicator size="small" color={colors.accentPressed} />
        <AppText variant="captionStrong" style={styles.flex}>
          {t('app.reservations.checking')}
        </AppText>
      </View>
    );
  }
  if (state === 'error' || state === 'expired' || state === 'none') {
    const text =
      state === 'error'
        ? message || t('app.errors.availabilityFailed')
        : state === 'expired'
          ? t('app.reservations.holdExpired')
          : t('app.reservations.noTables', { count: guests });
    return (
      <View style={[styles.hold, styles.holdBad]}>
        <Icon name="clock" size={18} color={colors.danger} />
        <AppText variant="captionStrong" style={styles.flex}>
          {text}
        </AppText>
        {state === 'none' ? null : (
          <Button label={t('restaurantPage.tryAgain')} size="sm" variant="outline" fullWidth={false} onPress={onRetry} />
        )}
      </View>
    );
  }
  return (
    <View style={styles.holdWrap}>
      <View style={styles.hold}>
        <Icon name="clock" size={18} color={colors.accentPressed} />
        <AppText variant="captionStrong" style={styles.flex}>
          {`${t('reservationPage.details.holdFor')} ${holdClock(secondsLeft)}`}
        </AppText>
      </View>
      <View style={styles.track}>
        <View style={[styles.bar, { width: `${(secondsLeft / HOLD_SECONDS) * 100}%` }]} />
      </View>
    </View>
  );
}

function DetailField({
  field,
  value,
  error,
  onChange,
  onBlur,
}: {
  field: ReservationField;
  value: string;
  error?: string;
  onChange: (value: string) => void;
  onBlur: () => void;
}) {
  const label = field.required ? field.label : `${field.label} ${t('app.reservations.optional')}`;
  // A choice list the schedule really fills; the customer field is always typed in.
  if (!field.isCustomer && field.options.length > 0) {
    return (
      <View style={styles.fieldBlock}>
        <AppText variant="captionStrong" color="primaryMuted">
          {label}
        </AppText>
        <View style={styles.chips}>
          {field.options.map(option => (
            <Chip
              key={option.value}
              label={option.label}
              selected={value === option.value}
              onPress={() => {
                onChange(value === option.value ? '' : option.value);
                onBlur();
              }}
            />
          ))}
        </View>
        {error ? (
          <AppText variant="caption" color="danger">
            {error}
          </AppText>
        ) : null}
      </View>
    );
  }
  const isPhone = field.id === 'phone';
  const isEmail = field.type === 'email';
  const multiline = field.id === 'note' || field.type === 'textarea';
  return (
    <TextField
      label={label}
      icon={field.isCustomer ? 'user' : isPhone ? 'phone' : isEmail ? 'mail' : undefined}
      placeholder={field.placeholder || undefined}
      value={value}
      onChangeText={onChange}
      onBlur={onBlur}
      error={error}
      multiline={multiline}
      maxLength={multiline ? 500 : undefined}
      keyboardType={isPhone ? 'phone-pad' : isEmail ? 'email-address' : field.type === 'number' ? 'number-pad' : 'default'}
      autoCapitalize={isEmail ? 'none' : field.isCustomer ? 'words' : 'sentences'}
      autoComplete={isPhone ? 'tel' : isEmail ? 'email' : field.isCustomer ? 'name' : 'off'}
    />
  );
}

function ProblemBox({ problem }: { problem: { kind: 'error' | 'rejected'; message: string } }) {
  return (
    <View style={styles.problem}>
      <AppText variant="bodyStrong" color="danger">
        {problem.kind === 'rejected' ? t('reservationPage.rejectedTitle') : t('app.reservations.failed')}
      </AppText>
      {problem.kind === 'rejected' ? (
        <>
          {problem.message ? (
            <AppText variant="caption">{t('reservationPage.rejectedReason', { reason: problem.message })}</AppText>
          ) : null}
          <AppText variant="caption" color="textMuted">
            {t('reservationPage.rejectedHint')}
          </AppText>
        </>
      ) : (
        <AppText variant="caption">{problem.message || t('app.errors.bookingFailed')}</AppText>
      )}
    </View>
  );
}

function SummaryItem({ icon, label }: { icon: 'calendar' | 'clock' | 'user'; label: string }) {
  return (
    <View style={styles.summaryItem}>
      <Icon name={icon} size={15} color={colors.accentPressed} />
      <AppText variant="captionStrong" numberOfLines={1}>
        {label}
      </AppText>
    </View>
  );
}

/** A request already with the restaurant: when, how many, and a way to its tracking screen. */
function WaitingCard({ reservation, onPress }: { reservation: PendingReservation; onPress: () => void }) {
  const when = `${formatReservationDate(reservation.date)} · ${reservation.time}`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${t('app.reservations.waitingCard')}. ${when}. ${t('app.reservations.guestCount', { count: reservation.guests })}`}
      onPress={onPress}
      style={({ pressed }) => [styles.waiting, pressed && styles.pressed]}>
      <View style={styles.waitingIcon}>
        <Icon name="calendar" size={18} color={colors.accentPressed} />
      </View>
      <View style={styles.flex}>
        <AppText variant="captionStrong" color="accent">
          {t('app.reservations.waitingCard')}
        </AppText>
        <AppText variant="bodyStrong">{when}</AppText>
        <AppText variant="caption" color="textMuted">
          {t('app.reservations.guestCount', { count: reservation.guests })} · {t('app.reservations.request')} #{reservation.id}
        </AppText>
      </View>
      <Icon name="chevronRight" size={18} color={colors.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  waiting: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, ...surfaces.card },
  waitingIcon: {
    width: 40,
    height: 40,
    borderRadius: radii.md,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.7 },
  another: { marginTop: spacing.sm },
  centre: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.sm, padding: SCREEN_GUTTER },
  content: { padding: SCREEN_GUTTER, paddingBottom: spacing.huge, gap: spacing.xl },
  block: { gap: spacing.md },
  blockHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },

  party: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, ...surfaces.card },
  partyIcon: {
    width: 40,
    height: 40,
    borderRadius: radii.md,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },

  period: { gap: spacing.sm },
  slots: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  slot: {
    minWidth: 92,
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  slotSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  slotBooked: { borderStyle: 'dashed', backgroundColor: colors.transparent },
  strike: { textDecorationLine: 'line-through' },

  summary: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, ...surfaces.card },
  summaryItem: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.xs },

  holdWrap: { gap: spacing.xs },
  hold: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radii.lg,
    backgroundColor: colors.accentSurface,
  },
  holdBad: { backgroundColor: colors.dangerSurface },
  track: { height: 4, borderRadius: 2, backgroundColor: colors.accentSoft, overflow: 'hidden' },
  bar: { height: 4, backgroundColor: colors.accent },

  bookingAs: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.lg,
    backgroundColor: colors.surfaceMuted,
  },
  fieldBlock: { gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },

  problem: { gap: spacing.xs, padding: spacing.md, borderRadius: radii.lg, backgroundColor: colors.dangerSurface },

  footer: {
    paddingHorizontal: SCREEN_GUTTER,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.divider,
    backgroundColor: colors.surface,
  },
});
