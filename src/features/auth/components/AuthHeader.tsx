import React, { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { AppText, IconButton, Logo } from '../../../components/ui';
import { spacing } from '../../../theme';
import { t } from '../../../i18n/setup';
import { LanguageButton } from '../../account/components/LanguageButton';

export type AuthHeaderProps = {
  title: string;
  subtitle?: string;
  eyebrow?: string;
  showLogo?: boolean;
  /** Overrides the back button — a multi-step form steps back before leaving. */
  onBack?: () => void;
  /**
   * Shows the language button opposite the back button. Only where nothing
   * typed would be lost: a new language remounts the screen.
   */
  showLanguage?: boolean;
};

/** Back button, optional wordmark, then the screen's title block. */
function AuthHeaderBase({ title, subtitle, eyebrow, showLogo = false, onBack, showLanguage = false }: AuthHeaderProps) {
  const navigation = useNavigation();
  const canGoBack = Boolean(onBack) || navigation.canGoBack();

  return (
    <View style={styles.wrapper}>
      {canGoBack || showLanguage ? (
        <View style={styles.topRow}>
          {canGoBack ? (
            <IconButton
              name="arrowLeft"
              accessibilityLabel={t('reservationPage.goBack')}
              variant="outline"
              onPress={onBack ?? navigation.goBack}
            />
          ) : (
            <View />
          )}
          {showLanguage ? <LanguageButton /> : null}
        </View>
      ) : null}

      {showLogo ? <Logo size={58} elevated /> : null}

      <View style={styles.titleBlock}>
        {eyebrow ? (
          <AppText variant="eyebrow" color="textAccent">
            {eyebrow}
          </AppText>
        ) : null}
        <AppText variant="display">{title}</AppText>
        {subtitle ? (
          <AppText variant="body" color="textMuted">
            {subtitle}
          </AppText>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: spacing.lg, paddingTop: spacing.sm },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  titleBlock: { gap: spacing.xs },
});

export const AuthHeader = memo(AuthHeaderBase);
