import React, { memo, useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText, IconButton } from '../../../components/ui';
import { colors, radii, spacing, surfaces } from '../../../theme';
import i18n, { t } from '../../../i18n/setup';

export type MonthCalendarProps = {
  /** ISO "YYYY-MM-DD". */
  value: string;
  onChange: (date: string) => void;
  month: Date;
  onChangeMonth: (month: Date) => void;
  /** Dates before this are not selectable, nor months before its month. */
  minDate: Date;
  /** Days the restaurant takes no bookings: disabled and marked closed. */
  isClosed?: (iso: string) => boolean;
};

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'] as const;
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
] as const;

/** Names in the current language through Intl; English where it can't say. */
function calendarName(date: Date, options: Intl.DateTimeFormatOptions, fallback: string): string {
  try {
    return new Intl.DateTimeFormat(i18n.language, options).format(date);
  } catch {
    return fallback;
  }
}
const monthName = (index: number) => calendarName(new Date(2000, index, 1), { month: 'long' }, MONTHS[index]);
// 2 Jan 2000 was a Sunday, the first column.
const weekdayName = (index: number) =>
  calendarName(new Date(2000, 0, 2 + index), { weekday: 'narrow' }, WEEKDAYS[index]);

const toIso = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`;

const startOfDay = (date: Date) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate());

/**
 * Month grid for picking a reservation date.
 *
 * Hand-rolled rather than pulled from a date library: the app needs exactly
 * one month view with one selection, and a library would add a dependency
 * plus its own theming layer for something this contained.
 */
function MonthCalendarBase({ value, onChange, month, onChangeMonth, minDate, isClosed }: MonthCalendarProps) {
  const cells = useMemo(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1);
    const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();

    // Leading blanks so the 1st lands under its real weekday.
    const leading: (Date | null)[] = Array.from({ length: first.getDay() }, () => null);
    const days = Array.from(
      { length: daysInMonth },
      (_, index) => new Date(month.getFullYear(), month.getMonth(), index + 1),
    );
    return [...leading, ...days];
  }, [month]);

  const min = startOfDay(minDate);
  const todayIso = toIso(min);
  const atFirstMonth =
    month.getFullYear() < min.getFullYear() ||
    (month.getFullYear() === min.getFullYear() && month.getMonth() <= min.getMonth());

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <IconButton
          name="chevronRight"
          accessibilityLabel={t('app.reservations.previousMonth')}
          variant="outline"
          size={36}
          style={atFirstMonth ? { ...styles.flip, ...styles.hidden } : styles.flip}
          disabled={atFirstMonth}
          onPress={() => onChangeMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
        />
        <AppText variant="h3">
          {monthName(month.getMonth())} {month.getFullYear()}
        </AppText>
        <IconButton
          name="chevronRight"
          accessibilityLabel={t('app.reservations.nextMonth')}
          variant="outline"
          size={36}
          onPress={() => onChangeMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
        />
      </View>

      <View style={styles.weekdays}>
        {WEEKDAYS.map((_, index) => (
          <AppText key={index} variant="label" color="textSubtle" align="center" style={styles.cell}>
            {weekdayName(index)}
          </AppText>
        ))}
      </View>

      <View style={styles.grid}>
        {cells.map((date, index) => {
          if (!date) {
            return <View key={`blank-${index}`} style={styles.cell} />;
          }

          const iso = toIso(date);
          const isSelected = iso === value;
          const isToday = iso === todayIso;
          const isPast = date < min;
          const closed = !isPast && (isClosed?.(iso) ?? false);
          const disabled = isPast || closed;

          return (
            <Pressable
              key={iso}
              accessibilityRole="button"
              accessibilityLabel={closed ? `${iso}, ${t('restaurantPage.closed')}` : iso}
              accessibilityState={{ selected: isSelected, disabled }}
              disabled={disabled}
              onPress={() => onChange(iso)}
              style={styles.cell}>
              <View
                style={[
                  styles.day,
                  isToday && !isSelected && styles.dayToday,
                  isSelected && styles.daySelected,
                ]}>
                <AppText
                  variant="captionStrong"
                  color={isSelected ? 'textInverse' : disabled ? 'textSubtle' : 'text'}
                  style={closed ? styles.closedDay : undefined}>
                  {date.getDate()}
                </AppText>
              </View>
              {closed ? (
                <AppText variant="label" color="textSubtle" numberOfLines={1} style={styles.closedLabel}>
                  {t('restaurantPage.closed')}
                </AppText>
              ) : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: spacing.lg,
    gap: spacing.md,
    ...surfaces.card,
  },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  flip: { transform: [{ rotate: '180deg' }] },
  weekdays: { flexDirection: 'row' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%`, alignItems: 'center', paddingVertical: spacing.xs },
  day: {
    width: 38,
    height: 38,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayToday: { borderWidth: 1.5, borderColor: colors.accent },
  daySelected: { backgroundColor: colors.primary },
  closedDay: { textDecorationLine: 'line-through' },
  closedLabel: { fontSize: 9, lineHeight: 11, marginTop: -2 },
  hidden: { opacity: 0 },
});

export const MonthCalendar = memo(MonthCalendarBase);
export { toIso };
