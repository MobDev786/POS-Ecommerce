import React, { forwardRef, useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import i18n, { t } from '../../i18n/setup';
import { colors, radii, spacing } from '../../theme';
import { countryName, flagEmoji, PHONE_COUNTRIES, type PhoneCountry } from '../../utils/phone';
import { Icon } from './Icon';
import { SheetModal } from './SheetModal';
import { AppText } from './Text';
import { TextField, type TextFieldProps, type TextFieldRef } from './TextField';

export type PhoneFieldProps = Omit<TextFieldProps, 'prefix' | 'keyboardType' | 'icon' | 'secure'> & {
  /** The country whose code goes before the digits. */
  country: PhoneCountry;
  onCountryChange: (country: PhoneCountry) => void;
};

/**
 * A phone number as a country and the digits after its code: the flag and
 * +code sit in the field and open a list of countries, so only the number
 * itself is typed. The value is the digits half; join it with joinPhone.
 */
export const PhoneField = forwardRef<TextFieldRef, PhoneFieldProps>(function PhoneFieldBase(
  { country, onCountryChange, ...rest },
  ref,
) {
  const [picking, setPicking] = useState(false);
  const name = countryName(country.iso, i18n.language);

  const pick = useCallback(
    (next: PhoneCountry) => {
      onCountryChange(next);
      setPicking(false);
    },
    [onCountryChange],
  );

  return (
    <>
      <TextField
        ref={ref}
        keyboardType="phone-pad"
        autoComplete="tel"
        textContentType="telephoneNumber"
        {...rest}
        prefix={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('app.phone.countryLabel', { country: `${name} +${country.code}` })}
            hitSlop={8}
            onPress={() => setPicking(true)}
            style={({ pressed }) => [styles.country, pressed && styles.pressed]}>
            <Text style={styles.flag}>{flagEmoji(country.iso)}</Text>
            <AppText variant="bodyStrong" color="textMuted">
              +{country.code}
            </AppText>
            <Icon name="chevronDown" size={14} color={colors.textMuted} />
          </Pressable>
        }
      />

      <SheetModal visible={picking} title={t('app.phone.countryTitle')} onClose={() => setPicking(false)}>
        <ScrollView style={styles.list} bounces={false} showsVerticalScrollIndicator={false}>
          {PHONE_COUNTRIES.map(option => {
            const isSelected = option.iso === country.iso;
            return (
              <Pressable
                key={option.iso}
                accessibilityRole="radio"
                accessibilityState={{ selected: isSelected }}
                onPress={() => pick(option)}
                style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
                <Text style={styles.flag}>{flagEmoji(option.iso)}</Text>
                <AppText variant={isSelected ? 'bodyStrong' : 'body'} style={styles.name} numberOfLines={1}>
                  {countryName(option.iso, i18n.language)}
                </AppText>
                <AppText variant="body" color="textMuted">
                  +{option.code}
                </AppText>
                <View style={styles.tick}>
                  {isSelected ? <Icon name="check" size={18} color={colors.accentPressed} /> : null}
                </View>
              </Pressable>
            );
          })}
        </ScrollView>
      </SheetModal>
    </>
  );
});

const styles = StyleSheet.create({
  country: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, borderRadius: radii.sm },
  flag: { fontSize: 20 },
  list: { flexGrow: 0, maxHeight: 420 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.divider,
  },
  name: { flex: 1 },
  tick: { width: 18 },
  pressed: { opacity: 0.6 },
});
