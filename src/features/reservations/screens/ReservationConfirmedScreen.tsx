import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, Linking } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import Clipboard from '@react-native-clipboard/clipboard';

import { Button } from '../../../components/ui';
import { t } from '../../../i18n/setup';
import type { RootStackParamList } from '../../../navigation/types';
import { formatReservationDate } from '../../../utils';
import { TrackingSummary, TrackingView, type SummaryRow } from '../../orders/components/TrackingView';
import { reservationSteps } from '../bookingFlow';
import { calendarLink } from '../reservationRules';

type Navigation = NativeStackNavigationProp<RootStackParamList>;

/**
 * The restaurant said yes. The same tracking screen, every step done: what was
 * booked, the number to quote, and a way to put it in the calendar.
 */
export function ReservationConfirmedScreen() {
  const navigation = useNavigation<Navigation>();
  const { params } = useRoute<RouteProp<RootStackParamList, 'ReservationConfirmed'>>();
  const reservation = params.result;
  const restaurant = reservation.restaurantName;
  const [copied, setCopied] = useState(false);

  const copyNumber = useCallback(() => {
    Clipboard.setString(reservation.id);
    setCopied(true);
    // The label goes back so the control still reads as reusable.
    setTimeout(() => setCopied(false), 2000);
  }, [reservation.id]);

  const done = useCallback(
    () => navigation.popTo('Merchant', { merchantId: reservation.merchantId }),
    [navigation, reservation.merchantId],
  );

  // Back leaves to the restaurant too, never to the finished form.
  const doneRef = useRef(done);
  doneRef.current = done;
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      doneRef.current();
      return true;
    });
    return () => subscription.remove();
  }, []);

  const guests = t('app.reservations.guestCount', { count: reservation.guests });
  const tables = reservation.tables?.length ? reservation.tables.join(', ') : '';
  const rows: SummaryRow[] = [
    { icon: 'calendar', text: `${formatReservationDate(reservation.date)} · ${reservation.time}`, strong: true },
    { icon: 'user', text: guests },
  ];
  if (tables) {
    rows.push({ icon: 'store', text: `${t('reservationPage.tableLabel')}: ${tables}` });
  }

  const addToCalendar = () => {
    Linking.openURL(
      calendarLink({
        title: restaurant,
        date: reservation.date,
        time: reservation.time,
        details: `${t('reservationPage.confirmation.reservationNumber')} #${reservation.id} · ${guests}`,
      }),
    ).catch(() => undefined);
  };

  return (
    <TrackingView
      tone="success"
      icon="check"
      status={t('reservationPage.confirmation.confirmed')}
      title={t('headings.reservation.onList')}
      text={t('reservationPage.confirmation.tableReady', { name: restaurant })}
      header={{
        eyebrow: t('headings.reservation.eyebrow'),
        title: restaurant,
        onClose: done,
        closeLabel: t('reservationPage.confirmation.done'),
      }}
      summary={
        <TrackingSummary
          rows={rows}
          reference={{
            label: t('reservationPage.confirmation.reservationNumber'),
            value: `#${reservation.id}`,
            onPress: copyNumber,
            actionLabel: copied ? t('reservationPage.confirmation.copied') : t('reservationPage.confirmation.copy'),
          }}
        />
      }
      steps={reservationSteps('confirmed', {
        sent: t('app.reservations.stepSent'),
        confirms: t('app.reservations.stepConfirms', { restaurant }),
        reserved: t('app.reservations.stepReserved'),
      })}
      footer={
        <>
          <Button label={t('reservationPage.confirmation.addCalendar')} iconLeft="calendar" onPress={addToCalendar} />
          <Button label={t('reservationPage.confirmation.done')} variant="ghost" onPress={done} />
        </>
      }
    />
  );
}
