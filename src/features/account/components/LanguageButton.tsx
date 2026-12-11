import React, { memo, useCallback } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';

import { AppText, Icon } from '../../../components/ui';
import { LanguageFlag } from './LanguageFlag';
import { colors, radii, spacing } from '../../../theme';
import { languageInfo } from '../../../i18n/languages';
import type { RootStackParamList } from '../../../navigation/types';

/**
 * A small flag-and-code pill that opens the language picker, as on the web. It needs no
 * account, so it sits wherever a guest might land first: the home header and
 * the sign-in and sign-up screens.
 */
function LanguageButtonBase() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { t, i18n } = useTranslation();
  const open = useCallback(() => navigation.navigate('Language'), [navigation]);
  const name = languageInfo(i18n.language)?.native ?? i18n.language;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${t('nav.language')}: ${name}`}
      hitSlop={spacing.sm}
      onPress={open}
      style={({ pressed }) => [styles.pill, pressed && styles.pressed]}>
      <LanguageFlag language={i18n.language} size={20} />
      <AppText variant="captionStrong">{i18n.language.toUpperCase()}</AppText>
      <Icon name="chevronDown" size={13} color={colors.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingLeft: spacing.sm,
    paddingRight: spacing.md,
    height: 36,
    borderRadius: radii.pill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  pressed: { opacity: 0.6 },
});

export const LanguageButton = memo(LanguageButtonBase);
