import React, { useEffect, useRef } from 'react';
import { BackHandler } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { t } from '../../../i18n/setup';
import type { RootStackParamList } from '../../../navigation/types';
import { useAppDispatch, useAppSelector } from '../../../store/hooks';
import { formatReservationDate } from '../../../utils';
import { TrackingLink, TrackingSummary, TrackingView } from '../../orders/components/TrackingView';
import { reservationSteps } from '../bookingFlow';
import { answerSeen, selectReservationAnswer, selectWaitingReservation, type PendingReservation } from '../reservationsSlice';
import { usePendingWatch } from '../reservationWatch';

type Navigation = NativeStackNavigationProp<RootStackParamList>;

/** The names the restaurant gave the tables, whatever shape they came in. */
const tableNames = (tables: readonly unknown[]): string[] =>
  tables
    .map(table => {
      if (typeof table === 'string' || typeof table === 'number') {
        return String(table);
      }
      const named = table as { label?: unknown; name?: unknown } | null;
      return String(named?.label ?? named?.name ?? '');
    })
    .filter(Boolean);

/**
 * The request is with the restaurant, on the same tracking screen orders use.
 * Both hubs are listened to while this is open, and the moment it answers the
 * screen moves on: to the confirmation, or back to the booking screen with
 * the reason.
 */
export function ReservationPendingScreen() {
  const navigation = useNavigation<Navigation>();
  const dispatch = useAppDispatch();
  const { params } = useRoute<RouteProp<RootStackParamList, 'ReservationPending'>>();
  const pending = useAppSelector(state => selectWaitingReservation(state, params.id));
  const answer = useAppSelector(selectReservationAnswer);

  // The reservation this screen is about, kept once the wait itself is cleared.
  const shown = useRef<PendingReservation | null>(pending);
  if (pending) {
    shown.current = pending;
  }
  const reservation = shown.current;
  const live = usePendingWatch(pending);

  useEffect(() => {
    if (!answer || answer.reservation.id !== reservation?.id) {
      return;
    }
    if (answer.status === 'confirmed') {
      dispatch(answerSeen());
      navigation.replace('ReservationConfirmed', {
        result: { ...answer.reservation, tables: tableNames(answer.tables) },
      });
    } else {
      // The booking screen shows the reason and checks availability again.
      navigation.popTo('Reservation', { merchantId: answer.reservation.merchantId });
    }
  }, [answer, reservation?.id, navigation, dispatch]);

  const close = () => {
    if (reservation) {
      navigation.popTo('Merchant', { merchantId: reservation.merchantId });
    } else {
      navigation.goBack();
    }
  };

  // Back on Android leaves the way the close button does, not to the form.
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      closeRef.current();
      return true;
    });
    return () => subscription.remove();
  }, []);

  if (!reservation) {
    return null;
  }
  const restaurant = reservation.restaurantName;

  return (
    <TrackingView
      tone="waiting"
      icon="calendar"
      status={t('app.reservations.stepSent')}
      title={t('app.reservations.waitingTitle', { restaurant })}
      text={t('app.reservations.waitingBody')}
      header={{
        eyebrow: t('headings.reservation.eyebrow'),
        title: restaurant,
        onClose: close,
        closeLabel: t('app.reservations.closePending'),
      }}
      summary={
        <TrackingSummary
          rows={[
            { icon: 'calendar', text: `${formatReservationDate(reservation.date)} · ${reservation.time}`, strong: true },
            { icon: 'user', text: t('app.reservations.guestCount', { count: reservation.guests }) },
          ]}
          reference={{ label: t('app.reservations.request'), value: `#${reservation.id}` }}
        />
      }
      steps={reservationSteps('waiting', {
        sent: t('app.reservations.stepSent'),
        confirms: t('app.reservations.stepConfirms', { restaurant }),
        reserved: t('app.reservations.stepReserved'),
      })}
      note={live ? undefined : { icon: 'bell', text: t('app.reservations.liveUnavailable') }}
      footer={<TrackingLink icon="bell" label={t('app.reservations.closePending')} onPress={close} />}
    />
  );
}
